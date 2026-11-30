import { Router } from 'express'
import { z } from 'zod'
import { db, isoNow } from '../db.ts'
import { destroyUserSessions, requireAdmin } from '../lib/auth.ts'
import { hashPassword } from '../lib/passwords.ts'
import { ADVENT_YEAR, addDays, adventDayFor, dateRange, localParts } from '../lib/time.ts'
import { dateSchema, newUserSchema, parse, passwordSchema, updateUserSchema } from '../lib/validation.ts'
import type { AccessEntry, AdminUserRow, DailyPoint, Overview, RankingResponse, RankingRow, Role } from '../../shared/types.ts'

/**
 * API do painel de administração. Todas as rotas exigem sessão de administrador.
 *
 * Métricas de participação contam apenas contas com o perfil «utilizador»
 * (colaboradores); os administradores ficam de fora para não distorcer a adesão.
 */
export const adminRouter = Router()
adminRouter.use(requireAdmin)

const CAMPAIGN_START = `${ADVENT_YEAR}-12-01`
const CAMPAIGN_END = `${ADVENT_YEAR}-12-24`

/** Intervalo por omissão: da 1.ª entrada registada (ou 1 dez) até 24 dez (ou hoje, se já passou). */
function defaultRange(today: string) {
  const first = (db.prepare('SELECT MIN(date) d FROM access_log').get() as { d: string | null }).d
  const from = [CAMPAIGN_START, first ?? CAMPAIGN_START, today].sort()[0]
  const to = today > CAMPAIGN_END ? today : CAMPAIGN_END
  return { from, to }
}

function rangeFromQuery(q: Record<string, unknown>, today: string) {
  const d = defaultRange(today)
  const from = dateSchema.safeParse(q.from).success ? String(q.from) : d.from
  const to = dateSchema.safeParse(q.to).success ? String(q.to) : d.to
  return from <= to ? { from, to } : { from: to, to: from }
}

// ------------------------------------------------------------------
// Visão geral: indicadores, evolução diária e presenças de um dia
// ------------------------------------------------------------------
adminRouter.get('/overview', (req, res) => {
  const { date: today } = localParts()
  const { from, to } = rangeFromQuery(req.query, today)
  const day = dateSchema.safeParse(req.query.date).success ? String(req.query.date) : today

  const one = <T>(sql: string, ...p: unknown[]) => db.prepare(sql).get(...p) as T

  const stats = {
    totalUsers: one<{ n: number }>(`SELECT COUNT(*) n FROM users WHERE role = 'user'`).n,
    activeUsers: one<{ n: number }>(`SELECT COUNT(*) n FROM users WHERE role = 'user' AND active = 1`).n,
    everAccessed: one<{ n: number }>(
      `SELECT COUNT(DISTINCT a.user_id) n FROM access_log a JOIN users u ON u.id = a.user_id WHERE u.role = 'user'`,
    ).n,
    accessesToday: one<{ n: number }>(
      `SELECT COUNT(*) n FROM access_log a JOIN users u ON u.id = a.user_id WHERE u.role = 'user' AND a.date = ?`,
      today,
    ).n,
    uniqueToday: one<{ n: number }>(
      `SELECT COUNT(DISTINCT a.user_id) n FROM access_log a JOIN users u ON u.id = a.user_id WHERE u.role = 'user' AND a.date = ?`,
      today,
    ).n,
    pendingResets: one<{ n: number }>(`SELECT COUNT(*) n FROM reset_requests WHERE resolved_at IS NULL`).n,
  }

  const rows = db
    .prepare(
      `SELECT a.date, COUNT(DISTINCT a.user_id) uniqueUsers, COUNT(*) sessions
       FROM access_log a JOIN users u ON u.id = a.user_id
       WHERE u.role = 'user' AND a.date BETWEEN ? AND ?
       GROUP BY a.date`,
    )
    .all(from, to) as { date: string; uniqueUsers: number; sessions: number }[]
  const byDate = new Map(rows.map((r) => [r.date, r]))
  const daily: DailyPoint[] = dateRange(from, to).map((d) => ({
    date: d,
    adventDay: adventDayFor(d),
    uniqueUsers: byDate.get(d)?.uniqueUsers ?? 0,
    sessions: byDate.get(d)?.sessions ?? 0,
  }))

  const entered = db
    .prepare(
      `SELECT u.id, u.name, u.email, MIN(a.time) firstTime, COUNT(*) sessions
       FROM access_log a JOIN users u ON u.id = a.user_id
       WHERE u.role = 'user' AND a.date = ?
       GROUP BY u.id ORDER BY firstTime`,
    )
    .all(day) as Overview['attendance']['entered']
  const missing = db
    .prepare(
      `SELECT u.id, u.name, u.email, (SELECT MAX(date) FROM access_log WHERE user_id = u.id) lastAccessDate
       FROM users u
       WHERE u.role = 'user' AND u.active = 1 AND substr(u.created_at, 1, 10) <= ?
         AND NOT EXISTS (SELECT 1 FROM access_log a WHERE a.user_id = u.id AND a.date = ?)
       ORDER BY u.name COLLATE NOCASE`,
    )
    .all(day, day) as Overview['attendance']['missing']

  const body: Overview = { today, stats, daily, attendance: { date: day, entered, missing } }
  res.json({ ...body, range: { from, to } })
})

// ------------------------------------------------------------------
// Tabela de utilizadores com métricas de acesso
// ------------------------------------------------------------------
function engagement(
  today: string,
  createdAt: string,
  lastAccess: string | null,
  daysLast7: number,
): AdminUserRow['engagement'] {
  if (!lastAccess) return 'nunca'
  const created = createdAt.slice(0, 10)
  // janela de 7 dias, encurtada para contas mais recentes
  const windowStart = [addDays(today, -6), created].sort().reverse()[0]
  const windowDays = dateRange(windowStart, today).length
  if (daysLast7 >= Math.max(1, Math.ceil(windowDays * 0.6))) return 'regular'
  if (lastAccess <= addDays(today, -3)) return 'parou'
  return 'ocasional'
}

adminRouter.get('/users', (req, res) => {
  const { date: today } = localParts()
  const { from, to } = rangeFromQuery(req.query, today)
  const q = typeof req.query.q === 'string' ? `%${req.query.q.trim().slice(0, 80)}%` : '%'
  const since7 = addDays(today, -6)

  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.username, u.role, u.active, u.created_at createdAt,
         (SELECT MAX(date || ' ' || time) FROM access_log WHERE user_id = u.id) lastAccess,
         (SELECT COUNT(*) FROM access_log WHERE user_id = u.id) totalAccesses,
         (SELECT COUNT(DISTINCT date) FROM access_log WHERE user_id = u.id AND date BETWEEN ? AND ?) daysAccessed,
         (SELECT COUNT(DISTINCT date) FROM access_log WHERE user_id = u.id AND date BETWEEN ? AND ?) daysLast7,
         (SELECT COUNT(*) FROM door_opens WHERE user_id = u.id) openedDoors
       FROM users u
       WHERE (u.name LIKE ? OR u.email LIKE ? OR IFNULL(u.username,'') LIKE ?)
       ORDER BY u.role = 'admin', u.name COLLATE NOCASE`,
    )
    .all(from, to, since7, today, q, q, q) as {
    id: number
    name: string
    email: string
    username: string | null
    role: Role
    active: number
    createdAt: string
    lastAccess: string | null
    totalAccesses: number
    daysAccessed: number
    daysLast7: number
    openedDoors: number
  }[]

  const daysInRange = dateRange(from, [to, today].sort()[0]).length
  const users: AdminUserRow[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    username: r.username,
    role: r.role,
    active: Boolean(r.active),
    createdAt: r.createdAt,
    lastAccessDate: r.lastAccess?.slice(0, 10) ?? null,
    lastAccessTime: r.lastAccess?.slice(11) ?? null,
    totalAccesses: r.totalAccesses,
    daysAccessed: r.daysAccessed,
    daysInRange,
    openedDoors: r.openedDoors,
    engagement: engagement(today, r.createdAt, r.lastAccess?.slice(0, 10) ?? null, r.daysLast7),
  }))
  res.json({ users, range: { from, to } })
})

/** Histórico individual de acessos. */
adminRouter.get('/users/:id/history', (req, res) => {
  const id = Number(req.params.id)
  const user = db.prepare('SELECT id, name, email, username, role, active, created_at createdAt FROM users WHERE id = ?').get(id)
  if (!user) return res.status(404).json({ error: 'Utilizador não encontrado.' })
  const entries = db
    .prepare('SELECT date, time, advent_day adventDay FROM access_log WHERE user_id = ? ORDER BY date DESC, time DESC LIMIT 1000')
    .all(id) as AccessEntry[]
  const doors = (db.prepare('SELECT day FROM door_opens WHERE user_id = ? ORDER BY day').all(id) as { day: number }[]).map((d) => d.day)
  res.json({ user, entries, openedDoors: doors })
})

// ------------------------------------------------------------------
// Gestão de contas
// ------------------------------------------------------------------
function conflictMessage(err: unknown): string | null {
  const msg = String((err as Error)?.message ?? '')
  if (msg.includes('users.email')) return 'Já existe uma conta com este email.'
  if (msg.includes('users.username')) return 'Este nome de utilizador já está a ser usado.'
  return null
}

adminRouter.post('/users', async (req, res) => {
  const data = parse(newUserSchema, req.body, res)
  if (!data) return
  const hash = await hashPassword(data.password)
  const t = isoNow()
  try {
    const info = db
      .prepare(
        `INSERT INTO users (name, email, username, password_hash, role, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
      )
      .run(data.name, data.email, data.username, hash, data.role, t, t)
    res.status(201).json({ id: Number(info.lastInsertRowid) })
  } catch (e) {
    const m = conflictMessage(e)
    if (m) return res.status(409).json({ error: m })
    throw e
  }
})

const activeAdminCount = () => (db.prepare(`SELECT COUNT(*) n FROM users WHERE role = 'admin' AND active = 1`).get() as { n: number }).n

adminRouter.patch('/users/:id', (req, res) => {
  const id = Number(req.params.id)
  const data = parse(updateUserSchema, req.body, res)
  if (!data) return
  const user = db.prepare('SELECT id, role, active FROM users WHERE id = ?').get(id) as { id: number; role: Role; active: number } | undefined
  if (!user) return res.status(404).json({ error: 'Utilizador não encontrado.' })

  const self = id === req.user!.id
  if (self && (data.active === false || data.role === 'user')) {
    return res.status(400).json({ error: 'Não podes desativar nem retirar permissões à tua própria conta.' })
  }
  const losingAdmin = user.role === 'admin' && user.active && (data.role === 'user' || data.active === false)
  if (losingAdmin && activeAdminCount() <= 1) {
    return res.status(400).json({ error: 'Tem de existir pelo menos um administrador ativo.' })
  }

  const fields: string[] = []
  const values: unknown[] = []
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue
    fields.push(`${k} = ?`)
    values.push(k === 'active' ? (v ? 1 : 0) : v)
  }
  if (!fields.length) return res.json({ ok: true })
  try {
    db.prepare(`UPDATE users SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`).run(...values, isoNow(), id)
  } catch (e) {
    const m = conflictMessage(e)
    if (m) return res.status(409).json({ error: m })
    throw e
  }
  if (data.active === false || data.role) destroyUserSessions(id) // permissões mudaram: novo login
  res.json({ ok: true })
})

adminRouter.put('/users/:id/password', async (req, res) => {
  const id = Number(req.params.id)
  const data = parse(z.object({ password: passwordSchema }), req.body, res)
  if (!data) return
  const exists = db.prepare('SELECT 1 FROM users WHERE id = ?').get(id)
  if (!exists) return res.status(404).json({ error: 'Utilizador não encontrado.' })
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(await hashPassword(data.password), isoNow(), id)
  // termina sessões abertas com a palavra-passe antiga (exceto a do próprio admin, se for ele)
  destroyUserSessions(id, id === req.user!.id ? req.user!.sessionId : undefined)
  db.prepare('UPDATE reset_requests SET resolved_at = ? WHERE user_id = ? AND resolved_at IS NULL').run(isoNow(), id)
  res.json({ ok: true })
})

adminRouter.delete('/users/:id', (req, res) => {
  const id = Number(req.params.id)
  if (id === req.user!.id) return res.status(400).json({ error: 'Não podes eliminar a tua própria conta.' })
  const user = db.prepare('SELECT role, active FROM users WHERE id = ?').get(id) as { role: Role; active: number } | undefined
  if (!user) return res.status(404).json({ error: 'Utilizador não encontrado.' })
  if (user.role === 'admin' && user.active && activeAdminCount() <= 1) {
    return res.status(400).json({ error: 'Tem de existir pelo menos um administrador ativo.' })
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(id)
  res.json({ ok: true })
})

// ------------------------------------------------------------------
// Pedidos de recuperação de palavra-passe
// ------------------------------------------------------------------
adminRouter.get('/reset-requests', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT r.id, r.created_at createdAt, u.id userId, u.name, u.email
       FROM reset_requests r JOIN users u ON u.id = r.user_id
       WHERE r.resolved_at IS NULL ORDER BY r.created_at`,
    )
    .all()
  res.json({ requests: rows })
})

adminRouter.post('/reset-requests/:id/dismiss', (req, res) => {
  db.prepare('UPDATE reset_requests SET resolved_at = ? WHERE id = ?').run(isoNow(), Number(req.params.id))
  res.json({ ok: true })
})

// ------------------------------------------------------------------
// Classificação por pontos (colaboradores)
//  · 1 ponto por cada dia do advento (1–24 dez) em que a pessoa entrou
//  · 1 ponto por cada card aberta
// Máximo: 48 pontos. Empates partilham a mesma posição (1, 1, 3…).
// ------------------------------------------------------------------
function buildRanking(): RankingResponse {
  const { date: today } = localParts()
  const elapsedDays = today < CAMPAIGN_START ? 0 : today > CAMPAIGN_END ? 24 : Number(today.slice(8))

  const users = db
    .prepare(`SELECT id, name, email, active FROM users WHERE role = 'user' ORDER BY name COLLATE NOCASE`)
    .all() as { id: number; name: string; email: string; active: number }[]
  const entries = db
    .prepare(
      `SELECT DISTINCT a.user_id uid, a.advent_day day FROM access_log a JOIN users u ON u.id = a.user_id
       WHERE u.role = 'user' AND a.advent_day IS NOT NULL`,
    )
    .all() as { uid: number; day: number }[]
  const cards = db
    .prepare(`SELECT d.user_id uid, d.day FROM door_opens d JOIN users u ON u.id = d.user_id WHERE u.role = 'user'`)
    .all() as { uid: number; day: number }[]

  const entered = new Set(entries.map((e) => `${e.uid}:${e.day}`))
  const opened = new Set(cards.map((c) => `${c.uid}:${c.day}`))

  const rows: RankingRow[] = users.map((u) => {
    const days = Array.from({ length: 24 }, (_, i) => ({
      day: i + 1,
      entered: entered.has(`${u.id}:${i + 1}`),
      card: opened.has(`${u.id}:${i + 1}`),
    }))
    const nEntries = days.filter((d) => d.entered).length
    const nCards = days.filter((d) => d.card).length
    return {
      rank: 0,
      id: u.id,
      name: u.name,
      email: u.email,
      active: Boolean(u.active),
      entries: nEntries,
      cards: nCards,
      points: nEntries + nCards,
      allDays: elapsedDays > 0 && days.slice(0, elapsedDays).every((d) => d.entered),
      days,
    }
  })

  rows.sort((a, b) => b.points - a.points || b.entries - a.entries || a.name.localeCompare(b.name, 'pt'))
  rows.forEach((r, i) => {
    r.rank = i > 0 && rows[i - 1].points === r.points ? rows[i - 1].rank : i + 1
  })
  return { elapsedDays, maxPoints: elapsedDays * 2, rows }
}

adminRouter.get('/ranking', (_req, res) => {
  res.json(buildRanking())
})

adminRouter.get('/export/ranking.csv', (_req, res) => {
  const { rows } = buildRanking()
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const header = ['Posição', 'Nome', 'Email', 'Pontos', 'Dias com entrada', 'Cards abertas', 'Todos os dias',
    ...Array.from({ length: 24 }, (_, i) => `Dia ${i + 1}`)]
  const lines = [
    header.map(esc).join(';'),
    ...rows.map((r) =>
      [r.rank, r.name, r.email, r.points, r.entries, r.cards, r.allDays ? 'Sim' : 'Não',
        ...r.days.map((d) => (d.entered ? 'E' : '') + (d.card ? 'C' : ''))].map(esc).join(';'),
    ),
  ]
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="classificacao_advento_2026.csv"')
  res.send('\uFEFF' + lines.join('\r\n'))
})

/** Exportação CSV dos acessos (para Excel). */
adminRouter.get('/export/access.csv', (req, res) => {
  const { date: today } = localParts()
  const { from, to } = rangeFromQuery(req.query, today)
  const rows = db
    .prepare(
      `SELECT u.name, u.email, a.date, a.time, a.advent_day
       FROM access_log a JOIN users u ON u.id = a.user_id
       WHERE a.date BETWEEN ? AND ? ORDER BY a.date, a.time`,
    )
    .all(from, to) as { name: string; email: string; date: string; time: string; advent_day: number | null }[]
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const lines = ['Nome;Email;Data;Hora;Dia do advento', ...rows.map((r) => [r.name, r.email, r.date, r.time, r.advent_day ?? ''].map(esc).join(';'))]
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="acessos_${from}_${to}.csv"`)
  res.send('﻿' + lines.join('\r\n'))
})
