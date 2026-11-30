import crypto from 'node:crypto'
import { Router } from 'express'
import { config } from '../config.ts'
import { db, isoNow } from '../db.ts'
import {
  clearFailures,
  createSession,
  destroySession,
  destroyUserSessions,
  isRateLimited,
  publicUser,
  recordFailure,
  requireUser,
} from '../lib/auth.ts'
import { getDummyHash, hashPassword, verifyPassword } from '../lib/passwords.ts'
import { z } from 'zod'
import { loginSchema, parse, passwordSchema, setupSchema } from '../lib/validation.ts'
import type { Role } from '../../shared/types.ts'

export const authRouter = Router()

// ------------------------------------------------------------------
// Configuração inicial: cria o PRIMEIRO administrador.
// Só funciona enquanto não existir nenhum administrador e exige um
// código de configuração de uso único: o valor de SETUP_TOKEN, ou um
// código aleatório gerado no arranque e escrito apenas no registo
// (log) do servidor. Não há credenciais pré-definidas no código.
// ------------------------------------------------------------------

const hasAdmin = () => Boolean(db.prepare(`SELECT 1 FROM users WHERE role = 'admin' LIMIT 1`).get())

let setupToken: string | null = null
export function initSetupToken() {
  if (hasAdmin()) return
  setupToken = config.setupToken ?? crypto.randomBytes(18).toString('base64url')
  if (!config.setupToken) {
    console.log('\n──────────────────────────────────────────────────────────')
    console.log(' Configuração inicial: ainda não existe administrador.')
    console.log(` Código de configuração (uso único): ${setupToken}`)
    console.log(' Abre a aplicação no browser e introduz este código.')
    console.log('──────────────────────────────────────────────────────────\n')
  }
}

const safeEqual = (a: string, b: string) => {
  const ba = crypto.createHash('sha256').update(a).digest()
  const bb = crypto.createHash('sha256').update(b).digest()
  return crypto.timingSafeEqual(ba, bb)
}

authRouter.get('/setup/status', (_req, res) => {
  res.json({ needsSetup: !hasAdmin() })
})

authRouter.post('/setup', async (req, res) => {
  if (hasAdmin()) return res.status(409).json({ error: 'A configuração inicial já foi concluída.' })
  const ipKey = `setup:${req.ip}`
  if (isRateLimited([ipKey])) return res.status(429).json({ error: 'Demasiadas tentativas. Tenta de novo dentro de 15 minutos.' })
  const data = parse(setupSchema, req.body, res)
  if (!data) return
  if (!setupToken || !safeEqual(data.token, setupToken)) {
    recordFailure([ipKey])
    return res.status(403).json({ error: 'Código de configuração inválido.', field: 'token' })
  }
  const hash = await hashPassword(data.password)
  const t = isoNow()
  const info = db
    .prepare(
      `INSERT INTO users (name, email, username, password_hash, role, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'admin', 1, ?, ?)`,
    )
    .run(data.name, data.email, data.username, hash, t, t)
  setupToken = null
  clearFailures([ipKey])
  createSession(res, req, Number(info.lastInsertRowid))
  res.status(201).json({ user: { id: Number(info.lastInsertRowid), name: data.name, email: data.email, username: data.username, role: 'admin' } })
})

// ------------------------------------------------------------------
// Login / logout / sessão atual
// ------------------------------------------------------------------

authRouter.post('/auth/login', async (req, res) => {
  const data = parse(loginSchema, req.body, res)
  if (!data) return
  const ident = data.identifier.toLowerCase()
  const keys = [`ip:${req.ip}`, `id:${ident}`]
  if (isRateLimited(keys)) {
    return res.status(429).json({ error: 'Demasiadas tentativas falhadas. Por segurança, aguarda 15 minutos e tenta de novo.' })
  }

  const user = db
    .prepare(`SELECT id, name, email, username, role, active, password_hash FROM users WHERE email = ? OR username = ?`)
    .get(ident, ident) as
    | { id: number; name: string; email: string; username: string | null; role: Role; active: number; password_hash: string }
    | undefined

  // Verifica sempre um hash (mesmo inexistente) para não revelar, pelo tempo, se a conta existe.
  const ok = await verifyPassword(data.password, user?.password_hash ?? (await getDummyHash()))
  if (!user || !ok) {
    recordFailure(keys)
    return res.status(401).json({ error: 'Email, nome de utilizador ou palavra-passe incorretos.' })
  }
  if (!user.active) {
    return res.status(403).json({ error: 'Esta conta está desativada. Fala com o administrador.' })
  }
  clearFailures(keys)
  createSession(res, req, user.id)
  res.json({ user: publicUser(user) })
})

authRouter.post('/auth/logout', (req, res) => {
  destroySession(req, res)
  res.json({ ok: true })
})

authRouter.get('/auth/me', requireUser, (req, res) => {
  res.json({ user: publicUser(req.user!) })
})

// ------------------------------------------------------------------
// Recuperar palavra-passe
// Não há envio de email: o pedido fica registado e aparece no painel
// do administrador, que define uma nova palavra-passe. A resposta é
// sempre a mesma, exista ou não a conta (não revela utilizadores).
// ------------------------------------------------------------------

authRouter.post('/auth/forgot', (req, res) => {
  const ident = typeof req.body?.identifier === 'string' ? req.body.identifier.trim().toLowerCase().slice(0, 160) : ''
  if (!ident) return res.status(400).json({ error: 'Indica o email ou o nome de utilizador.', field: 'identifier' })
  const key = `forgot:${req.ip}`
  if (!isRateLimited([key])) {
    recordFailure([key]) // conta pedidos para limitar abusos
    const user = db.prepare('SELECT id FROM users WHERE email = ? OR username = ?').get(ident, ident) as { id: number } | undefined
    const pending = user
      ? db.prepare('SELECT 1 FROM reset_requests WHERE user_id = ? AND resolved_at IS NULL').get(user.id)
      : null
    if (user && !pending) {
      db.prepare('INSERT INTO reset_requests (identifier, user_id, created_at) VALUES (?, ?, ?)').run(ident, user.id, isoNow())
    }
  }
  res.json({
    ok: true,
    message: 'Se existir uma conta com estes dados, o pedido foi enviado ao administrador, que te fará chegar uma nova palavra-passe.',
  })
})

// ------------------------------------------------------------------
// O próprio utilizador muda a palavra-passe (ex.: depois de o admin a definir)
// ------------------------------------------------------------------
authRouter.post('/auth/password', requireUser, async (req, res) => {
  const data = parse(z.object({ current: z.string().min(1, 'Indica a palavra-passe atual.').max(200), password: passwordSchema }), req.body, res)
  if (!data) return
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as { password_hash: string }
  if (!(await verifyPassword(data.current, row.password_hash))) {
    return res.status(400).json({ error: 'A palavra-passe atual não está correta.', field: 'current' })
  }
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(await hashPassword(data.password), isoNow(), req.user!.id)
  destroyUserSessions(req.user!.id, req.user!.sessionId)
  res.json({ ok: true })
})
