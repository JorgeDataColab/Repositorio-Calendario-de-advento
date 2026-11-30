import { Router, type Response } from 'express'
import { z } from 'zod'
import { all, isoNow, one, run, uniqueViolation } from '../db.ts'
import { destroyUserSessions, requireAdmin } from '../lib/auth.ts'
import { hashPassword } from '../lib/passwords.ts'
import { ADVENT_YEAR, addDays, adventDayFor, dateRange, localParts } from '../lib/time.ts'
import { dateSchema, newUserSchema, parse, passwordSchema, updateUserSchema } from '../lib/validation.ts'
import { ADVENT_DAYS, adventDayInfo } from '../../shared/calendarDays.ts'
import type { AccessEntry, AdminUserRow, DailyPoint, Overview, RankingResponse, RankingRow, Role } from '../../shared/types.ts'

/**
 * API do painel de administração. Todas as rotas exigem sessão de administrador.
 *
 * Métricas de participação contam apenas contas com o perfil «utilizador»
 * (colaboradores); os administradores ficam de fora para não distorcer a adesão.
 *
 * Nota Postgres: aliases em camelCase vão entre aspas ("uniqueUsers") e as
 * contagens são convertidas para inteiro (::int).
 */
export const adminRouter = Router()
adminRouter.use(requireAdmin)

const CAMPAIGN_START = `${ADVENT_YEAR}-12-01`
const CAMPAIGN_END = `${ADVENT_YEAR}-12-${ADVENT_DAYS}`

/** Intervalo por omissão: da 1.ª entrada registada (ou 1 dez) até 24 dez (ou hoje, se já passou). */
async function defaultRange(today: string) {
  const first = (await one<{ d: string | null }>('SELECT MIN(date) AS d FROM access_log'))?.d ?? null
  const from = [CAMPAIGN_START, first ?? CAMPAIGN_START, today].sort()[0]
  const to = today > CAMPAIGN_END ? today : CAMPAIGN_END
  return { from, to }
}

async function rangeFromQuery(q: Record<string, unknown>, today: string) {
  const d = await defaultRange(today)
  const from = dateSchema.safeParse(q.from).success ? String(q.from) : d.from
  const to = dateSchema.safeParse(q.to).success ? String(q.to) : d.to
  return from <= to ? { from, to } : { from: to, to: from }
}

const count = async (sql: string, params: unknown[] = []) => (await one<{ n: number }>(sql, params))?.n ?? 0

// ------------------------------------------------------------------
// Visão geral: indicadores, evolução diária e presenças de um dia
// ------------------------------------------------------------------
adminRouter.get('/overview', async (req, res) => {
  const { date: today } = localParts()
  const { from, to } = await rangeFromQuery(req.query, today)
  const day = dateSchema.safeParse(req.query.date).success ? String(req.query.date) : today

  const stats = {
    totalUsers: await count(`SELECT COUNT(*)::int AS n FROM users WHERE role = 'user'`),
    activeUsers: await count(`SELECT COUNT(*)::int AS n FROM users WHERE role = 'user' AND active = 1`),
    everAccessed: await count(
      `SELECT COUNT(DISTINCT a.user_id)::int AS n FROM access_log a JOIN users u ON u.id = a.user_id WHERE u.role = 'user'`,
    ),
    accessesToday: await count(
      `SELECT COUNT(*)::int AS n FROM access_log a JOIN users u ON u.id = a.user_id WHERE u.role = 'user' AND a.date = $1`,
      [today],
    ),
    uniqueToday: await count(
      `SELECT COUNT(DISTINCT a.user_id)::int AS n FROM access_log a JOIN users u ON u.id = a.user_id WHERE u.role = 'user' AND a.date = $1`,
      [today],
    ),
    pendingResets: await count(`SELECT COUNT(*)::int AS n FROM reset_requests WHERE resolved_at IS NULL`),
  }

  const rows = await all<{ date: string; uniqueUsers: number; sessions: number }>(
    `SELECT a.date, COUNT(DISTINCT a.user_id)::int AS "uniqueUsers", COUNT(*)::int AS sessions
     FROM access_log a JOIN users u ON u.id = a.user_id
     WHERE u.role = 'user' AND a.date BETWEEN $1 AND $2
     GROUP BY a.date`,
    [from, to],
  )
  const byDate = new Map(rows.map((r) => [r.date, r]))
  const daily: DailyPoint[] = dateRange(from, to).map((d) => ({
    date: d,
    adventDay: adventDayFor(d),
    uniqueUsers: byDate.get(d)?.uniqueUsers ?? 0,
    sessions: byDate.get(d)?.sessions ?? 0,
  }))

  const entered = await all<Overview['attendance']['entered'][number]>(
    `SELECT u.id, u.name, u.email, MIN(a.time) AS "firstTime", COUNT(*)::int AS sessions
     FROM access_log a JOIN users u ON u.id = a.user_id
     WHERE u.role = 'user' AND a.date = $1
     GROUP BY u.id, u.name, u.email ORDER BY "firstTime"`,
    [day],
  )
  const missing = await all<Overview['attendance']['missing'][number]>(
    `SELECT u.id, u.name, u.email, (SELECT MAX(date) FROM access_log WHERE user_id = u.id) AS "lastAccessDate"
     FROM users u
     WHERE u.role = 'user' AND u.active = 1 AND substr(u.created_at, 1, 10) <= $1
       AND NOT EXISTS (SELECT 1 FROM access_log a WHERE a.user_id = u.id AND a.date = $1)
     ORDER BY lower(u.name)`,
    [day],
  )

  const body: Overview = { today, stats, daily, attendance: { date: day, entered, missing } }
  res.json({ ...body, range: { from, to } })
})

// ------------------------------------------------------------------
// Tabela de utilizadores com métricas de acesso
// ------------------------------------------------------------------
function engagement(today: string, createdAt: string, lastAccess: string | null, daysLast7: number): AdminUserRow['engagement'] {
  if (!lastAccess) return 'nunca'
  const created = createdAt.slice(0, 10)
  // janela de 7 dias, encurtada para contas mais recentes
  const windowStart = [addDays(today, -6), created].sort().reverse()[0]
  const windowDays = dateRange(windowStart, today).length
  if (daysLast7 >= Math.max(1, Math.ceil(windowDays * 0.6))) return 'regular'
  if (lastAccess <= addDays(today, -3)) return 'parou'
  return 'ocasional'
}

/** Escapa % e _ para a pesquisa ser literal. */
const likeTerm = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`

adminRouter.get('/users', async (req, res) => {
  const { date: today } = localParts()
  const { from, to } = await rangeFromQuery(req.query, today)
  const q = typeof req.query.q === 'string' ? likeTerm(req.query.q.trim().slice(0, 80)) : '%'
  const since7 = addDays(today, -6)

  const rows = await all<{
    id: number
    name: string
    email: string
    username: string | null
    role: Role
    active: number
    signup: 'admin' | 'self' | 'setup'
    createdAt: string
    lastAccess: string | null
    totalAccesses: number
    daysAccessed: number
    daysLast7: number
    openedDoors: number
  }>(
    `SELECT u.id, u.name, u.email, u.username, u.role, u.active, u.signup, u.created_at AS "createdAt",
       (SELECT MAX(date || ' ' || time) FROM access_log WHERE user_id = u.id) AS "lastAccess",
       (SELECT COUNT(*)::int FROM access_log WHERE user_id = u.id) AS "totalAccesses",
       (SELECT COUNT(DISTINCT date)::int FROM access_log WHERE user_id = u.id AND date BETWEEN $1 AND $2) AS "daysAccessed",
       (SELECT COUNT(DISTINCT date)::int FROM access_log WHERE user_id = u.id AND date BETWEEN $3 AND $4) AS "daysLast7",
       (SELECT COUNT(*)::int FROM door_opens WHERE user_id = u.id) AS "openedDoors"
     FROM users u
     WHERE (u.name ILIKE $5 OR u.email ILIKE $5 OR COALESCE(u.username, '') ILIKE $5)
     ORDER BY u.role = 'admin', lower(u.name)`,
    [from, to, since7, today, q],
  )

  const daysInRange = dateRange(from, [to, today].sort()[0]).length
  const users: AdminUserRow[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    username: r.username,
    role: r.role,
    active: Boolean(r.active),
    selfRegistered: r.signup === 'self',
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
adminRouter.get('/users/:id/history', async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Pedido inválido.' })
  const user = await one(`SELECT id, name, email, username, role, active, created_at AS "createdAt" FROM users WHERE id = $1`, [id])
  if (!user) return res.status(404).json({ error: 'Utilizador não encontrado.' })
  const entries = await all<AccessEntry>(
    `SELECT date, time, advent_day AS "adventDay" FROM access_log WHERE user_id = $1 ORDER BY date DESC, time DESC LIMIT 1000`,
    [id],
  )
  const doors = (await all<{ day: number }>('SELECT day FROM door_opens WHERE user_id = $1 ORDER BY day', [id])).map((d) => d.day)
  res.json({ user, entries, openedDoors: doors })
})

// ------------------------------------------------------------------
// Gestão de contas
// ------------------------------------------------------------------
function conflict(err: unknown, res: Response): boolean {
  const field = uniqueViolation(err)
  if (!field) return false
  res.status(409).json({
    error: field === 'email' ? 'Já existe uma conta com este email.' : 'Este nome de utilizador já está a ser usado.',
    field,
  })
  return true
}

adminRouter.post('/users', async (req, res) => {
  const data = parse(newUserSchema, req.body, res)
  if (!data) return
  const hash = await hashPassword(data.password)
  const t = isoNow()
  try {
    const row = await one<{ id: number }>(
      `INSERT INTO users (name, email, username, password_hash, role, active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 1, $6, $6) RETURNING id`,
      [data.name, data.email, data.username, hash, data.role, t],
    )
    res.status(201).json({ id: row!.id })
  } catch (e) {
    if (!conflict(e, res)) throw e
  }
})

const activeAdminCount = () => count(`SELECT COUNT(*)::int AS n FROM users WHERE role = 'admin' AND active = 1`)

adminRouter.patch('/users/:id', async (req, res) => {
  const id = Number(req.params.id)
  const data = parse(updateUserSchema, req.body, res)
  if (!data) return
  const user = await one<{ id: number; role: Role; active: number }>('SELECT id, role, active FROM users WHERE id = $1', [id])
  if (!user) return res.status(404).json({ error: 'Utilizador não encontrado.' })

  const self = id === req.user!.id
  if (self && (data.active === false || data.role === 'user')) {
    return res.status(400).json({ error: 'Não podes desativar nem retirar permissões à tua própria conta.' })
  }
  const losingAdmin = user.role === 'admin' && user.active && (data.role === 'user' || data.active === false)
  if (losingAdmin && (await activeAdminCount()) <= 1) {
    return res.status(400).json({ error: 'Tem de existir pelo menos um administrador ativo.' })
  }

  // Só se alteram os campos enviados (campos ausentes ficam como estão)
  const allowed = ['name', 'email', 'username', 'role', 'active'] as const
  const fields: string[] = []
  const values: unknown[] = []
  for (const k of allowed) {
    if (!(k in data) || data[k] === undefined) continue
    values.push(k === 'active' ? (data[k] ? 1 : 0) : data[k])
    fields.push(`${k} = $${values.length}`)
  }
  if (!fields.length) return res.json({ ok: true })
  values.push(isoNow(), id)
  try {
    await run(`UPDATE users SET ${fields.join(', ')}, updated_at = $${values.length - 1} WHERE id = $${values.length}`, values)
  } catch (e) {
    if (conflict(e, res)) return
    throw e
  }
  if (data.active === false || (data.role && data.role !== user.role)) await destroyUserSessions(id) // permissões mudaram: novo login
  res.json({ ok: true })
})

adminRouter.put('/users/:id/password', async (req, res) => {
  const id = Number(req.params.id)
  const data = parse(z.object({ password: passwordSchema }), req.body, res)
  if (!data) return
  const exists = await one('SELECT 1 FROM users WHERE id = $1', [id])
  if (!exists) return res.status(404).json({ error: 'Utilizador não encontrado.' })
  await run('UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3', [await hashPassword(data.password), isoNow(), id])
  // termina sessões abertas com a palavra-passe antiga (exceto a do próprio admin, se for ele)
  await destroyUserSessions(id, id === req.user!.id ? req.user!.sessionId : undefined)
  await run('UPDATE reset_requests SET resolved_at = $1 WHERE user_id = $2 AND resolved_at IS NULL', [isoNow(), id])
  res.json({ ok: true })
})

adminRouter.delete('/users/:id', async (req, res) => {
  const id = Number(req.params.id)
  if (id === req.user!.id) return res.status(400).json({ error: 'Não podes eliminar a tua própria conta.' })
  const user = await one<{ role: Role; active: number }>('SELECT role, active FROM users WHERE id = $1', [id])
  if (!user) return res.status(404).json({ error: 'Utilizador não encontrado.' })
  if (user.role === 'admin' && user.active && (await activeAdminCount()) <= 1) {
    return res.status(400).json({ error: 'Tem de existir pelo menos um administrador ativo.' })
  }
  await run('DELETE FROM users WHERE id = $1', [id])
  res.json({ ok: true })
})

// ------------------------------------------------------------------
// Pedidos de recuperação de palavra-passe
// ------------------------------------------------------------------
adminRouter.get('/reset-requests', async (_req, res) => {
  const rows = await all(
    `SELECT r.id, r.created_at AS "createdAt", u.id AS "userId", u.name, u.email
     FROM reset_requests r JOIN users u ON u.id = r.user_id
     WHERE r.resolved_at IS NULL ORDER BY r.created_at`,
  )
  res.json({ requests: rows })
})

adminRouter.post('/reset-requests/:id/dismiss', async (req, res) => {
  await run('UPDATE reset_requests SET resolved_at = $1 WHERE id = $2', [isoNow(), Number(req.params.id) || 0])
  res.json({ ok: true })
})

// ------------------------------------------------------------------
// Classificação por pontos (colaboradores)
//  · 1 ponto por cada dia do calendário (1–24 dez) em que a pessoa entrou
//  · 1 ponto por cada card aberta (mesmo que depois a tenha voltado a fechar)
// Máximo: 48 pontos. Empates partilham a mesma posição (1, 1, 3…).
// ------------------------------------------------------------------
async function buildRanking(): Promise<RankingResponse> {
  const { date: today } = localParts()
  const elapsedDays = today < CAMPAIGN_START ? 0 : today > CAMPAIGN_END ? ADVENT_DAYS : Number(today.slice(8))

  const users = await all<{ id: number; name: string; email: string; active: number }>(
    `SELECT id, name, email, active FROM users WHERE role = 'user' ORDER BY lower(name)`,
  )
  const entries = await all<{ uid: number; day: number }>(
    `SELECT DISTINCT a.user_id AS uid, a.advent_day AS day FROM access_log a JOIN users u ON u.id = a.user_id
     WHERE u.role = 'user' AND a.advent_day IS NOT NULL`,
  )
  const cards = await all<{ uid: number; day: number }>(
    `SELECT d.user_id AS uid, d.day FROM door_opens d JOIN users u ON u.id = d.user_id WHERE u.role = 'user'`,
  )

  const entered = new Set(entries.map((e) => `${e.uid}:${e.day}`))
  const opened = new Set(cards.map((c) => `${c.uid}:${c.day}`))

  const rows: RankingRow[] = users.map((u) => {
    const days = Array.from({ length: ADVENT_DAYS }, (_, i) => ({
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
      // «Todos os dias» = todos os dias ÚTEIS já decorridos (fins de semana e feriados não contam como falta)
      allDays: elapsedDays > 0 && days.slice(0, elapsedDays).filter((d) => !adventDayInfo(d.day).nonWorking).every((d) => d.entered),
      days,
    }
  })

  rows.sort((a, b) => b.points - a.points || b.entries - a.entries || a.name.localeCompare(b.name, 'pt'))
  rows.forEach((r, i) => {
    r.rank = i > 0 && rows[i - 1].points === r.points ? rows[i - 1].rank : i + 1
  })
  return { elapsedDays, maxPoints: elapsedDays * 2, rows }
}

adminRouter.get('/ranking', async (_req, res) => {
  res.json(await buildRanking())
})

/**
 * Células CSV seguras para Excel: entre aspas e, se começarem por = + - @
 * (fórmulas), precedidas de um apóstrofo para não serem executadas.
 */
const csvCell = (v: unknown) => {
  let s = String(v ?? '')
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

function sendCsv(res: Response, filename: string, lines: string[]) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  res.send('﻿' + lines.join('\r\n'))
}

adminRouter.get('/export/ranking.csv', async (_req, res) => {
  const { rows } = await buildRanking()
  const header = ['Posição', 'Nome', 'Email', 'Pontos', 'Dias com entrada', 'Cards abertas', 'Todos os dias úteis', ...Array.from({ length: ADVENT_DAYS }, (_, i) => `Dia ${i + 1}`)]
  sendCsv(res, 'classificacao_advento_2026.csv', [
    header.map(csvCell).join(';'),
    ...rows.map((r) =>
      [r.rank, r.name, r.email, r.points, r.entries, r.cards, r.allDays ? 'Sim' : 'Não', ...r.days.map((d) => (d.entered ? 'E' : '') + (d.card ? 'C' : ''))]
        .map(csvCell)
        .join(';'),
    ),
  ])
})

/** Exportação CSV dos acessos (para Excel). */
adminRouter.get('/export/access.csv', async (req, res) => {
  const { date: today } = localParts()
  const { from, to } = await rangeFromQuery(req.query, today)
  const rows = await all<{ name: string; email: string; date: string; time: string; advent_day: number | null }>(
    `SELECT u.name, u.email, a.date, a.time, a.advent_day
     FROM access_log a JOIN users u ON u.id = a.user_id
     WHERE a.date BETWEEN $1 AND $2 ORDER BY a.date, a.time`,
    [from, to],
  )
  sendCsv(res, `acessos_${from}_${to}.csv`, [
    ['Nome', 'Email', 'Data', 'Hora', 'Dia do advento'].map(csvCell).join(';'),
    ...rows.map((r) => [r.name, r.email, r.date, r.time, r.advent_day ?? ''].map(csvCell).join(';')),
  ])
})
