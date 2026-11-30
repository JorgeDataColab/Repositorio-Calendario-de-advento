import crypto from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { config } from '../config.ts'
import { isoNow, one, run } from '../db.ts'
import {
  clearFailures,
  createSession,
  destroySession,
  destroyUserSessions,
  isRateLimited,
  loginLimits,
  publicUser,
  recordFailure,
  requireUser,
} from '../lib/auth.ts'
import { getDummyHash, hashPassword, verifyPassword } from '../lib/passwords.ts'
import { loginSchema, parse, passwordSchema, registerSchema, setupSchema } from '../lib/validation.ts'
import type { Role } from '../../shared/types.ts'

export const authRouter = Router()

// ------------------------------------------------------------------
// Configuração inicial: cria o PRIMEIRO administrador.
// Só funciona enquanto não existir nenhum administrador e exige um código
// de uso único: o valor de SETUP_TOKEN ou, se não estiver definido, um
// código aleatório gerado uma vez, guardado na base de dados (para valer
// em todas as instâncias do servidor) e escrito apenas no registo (log).
// Não há credenciais pré-definidas no código.
// ------------------------------------------------------------------

const hasAdmin = async () => Boolean(await one(`SELECT 1 FROM users WHERE role = 'admin' LIMIT 1`))

async function storedSetupToken(): Promise<string> {
  const row = await one<{ value: string }>(`SELECT value FROM app_settings WHERE key = 'setup_token'`)
  if (row) return row.value
  const token = crypto.randomBytes(18).toString('base64url')
  await run(`INSERT INTO app_settings (key, value) VALUES ('setup_token', $1) ON CONFLICT (key) DO NOTHING`, [token])
  return (await one<{ value: string }>(`SELECT value FROM app_settings WHERE key = 'setup_token'`))!.value
}

/** Chamado no arranque: se ainda não houver administrador, mostra o código no registo. */
export async function announceSetupToken() {
  if (await hasAdmin()) return
  if (config.setupToken) {
    console.log('Configuração inicial pendente: usa o valor da variável SETUP_TOKEN.')
    return
  }
  const token = await storedSetupToken()
  console.log('\n──────────────────────────────────────────────────────────')
  console.log(' Configuração inicial: ainda não existe administrador.')
  console.log(` Código de configuração (uso único): ${token}`)
  console.log(' Abre a aplicação no browser e introduz este código.')
  console.log('──────────────────────────────────────────────────────────\n')
}

const safeEqual = (a: string, b: string) => {
  const ba = crypto.createHash('sha256').update(a).digest()
  const bb = crypto.createHash('sha256').update(b).digest()
  return crypto.timingSafeEqual(ba, bb)
}

authRouter.get('/setup/status', async (_req, res) => {
  res.json({
    needsSetup: !(await hasAdmin()),
    signupEnabled: config.allowSignup,
    allowedEmailDomains: config.allowedEmailDomains,
  })
})

// ------------------------------------------------------------------
// Registo próprio dos colaboradores
// Qualquer pessoa com um email de um domínio permitido (@datacolab.pt) cria
// a sua conta e entra logo — SEMPRE como colaborador. Só um administrador
// pode depois promovê-la a administrador (ou desativá-la).
// ------------------------------------------------------------------
authRouter.post('/auth/register', async (req, res) => {
  if (!config.allowSignup) return res.status(403).json({ error: 'O registo está fechado. Pede uma conta ao administrador.' })
  if (!(await hasAdmin())) return res.status(409).json({ error: 'A plataforma ainda não foi configurada pelo administrador.' })
  const limits = [{ key: `register:${req.ip}`, max: 20 }]
  if (await isRateLimited(limits)) return res.status(429).json({ error: 'Demasiados registos a partir desta rede. Tenta de novo dentro de 15 minutos.' })
  const data = parse(registerSchema, req.body, res)
  if (!data) return
  await recordFailure(limits) // conta registos por IP (limita abusos)
  const t = isoNow()
  const created = await one<{ id: number }>(
    `INSERT INTO users (name, email, username, password_hash, role, active, signup, created_at, updated_at)
     VALUES ($1, $2, NULL, $3, 'user', 1, 'self', $4, $4)
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    [data.name, data.email, await hashPassword(data.password), t],
  )
  if (!created) {
    return res.status(409).json({ error: 'Já existe uma conta com este email. Inicia sessão ou usa «Esqueceste-te da palavra-passe?».', field: 'email' })
  }
  await createSession(res, req, created.id)
  res.status(201).json({ user: { id: created.id, name: data.name, email: data.email, username: null, role: 'user' } })
})

authRouter.post('/setup', async (req, res) => {
  if (await hasAdmin()) return res.status(409).json({ error: 'A configuração inicial já foi concluída.' })
  const limits = [{ key: `setup:${req.ip}`, max: 8 }]
  if (await isRateLimited(limits)) return res.status(429).json({ error: 'Demasiadas tentativas. Tenta de novo dentro de 15 minutos.' })
  const data = parse(setupSchema, req.body, res)
  if (!data) return
  const expected = config.setupToken ?? (await storedSetupToken())
  if (!safeEqual(data.token, expected)) {
    await recordFailure(limits)
    return res.status(403).json({ error: 'Código de configuração inválido.', field: 'token' })
  }
  const hash = await hashPassword(data.password)
  const t = isoNow()
  // Insere só se continuar a não haver administrador (evita dois pedidos simultâneos)
  const created = await one<{ id: number }>(
    `INSERT INTO users (name, email, username, password_hash, role, active, signup, created_at, updated_at)
     SELECT $1, $2, $3, $4, 'admin', 1, 'setup', $5, $5
     WHERE NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin')
     RETURNING id`,
    [data.name, data.email, data.username, hash, t],
  )
  if (!created) return res.status(409).json({ error: 'A configuração inicial já foi concluída.' })
  await run(`DELETE FROM app_settings WHERE key = 'setup_token'`)
  await clearFailures(limits)
  await createSession(res, req, created.id)
  res.status(201).json({ user: { id: created.id, name: data.name, email: data.email, username: data.username, role: 'admin' } })
})

// ------------------------------------------------------------------
// Login / logout / sessão atual
// ------------------------------------------------------------------

authRouter.post('/auth/login', async (req, res) => {
  const data = parse(loginSchema, req.body, res)
  if (!data) return
  const ident = data.identifier.toLowerCase()
  const limits = loginLimits(req.ip, ident)
  if (await isRateLimited(limits)) {
    return res.status(429).json({ error: 'Demasiadas tentativas falhadas. Por segurança, aguarda 15 minutos e tenta de novo.' })
  }

  const user = await one<{ id: number; name: string; email: string; username: string | null; role: Role; active: number; password_hash: string }>(
    `SELECT id, name, email, username, role, active, password_hash FROM users WHERE email = $1 OR username = $1`,
    [ident],
  )

  // Verifica sempre um hash (mesmo inexistente) para não revelar, pelo tempo, se a conta existe.
  const ok = await verifyPassword(data.password, user?.password_hash ?? (await getDummyHash()))
  if (!user || !ok) {
    await recordFailure(limits)
    return res.status(401).json({ error: 'Email, nome de utilizador ou palavra-passe incorretos.' })
  }
  if (!user.active) {
    return res.status(403).json({ error: 'Esta conta está desativada. Fala com o administrador.' })
  }
  await clearFailures(limits)
  await createSession(res, req, user.id)
  res.json({ user: publicUser(user) })
})

authRouter.post('/auth/logout', async (req, res) => {
  await destroySession(req, res)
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

authRouter.post('/auth/forgot', async (req, res) => {
  const ident = typeof req.body?.identifier === 'string' ? req.body.identifier.trim().toLowerCase().slice(0, 160) : ''
  if (!ident) return res.status(400).json({ error: 'Indica o email ou o nome de utilizador.', field: 'identifier' })
  const limits = [{ key: `forgot:${req.ip}`, max: 20 }]
  if (!(await isRateLimited(limits))) {
    await recordFailure(limits) // conta pedidos para limitar abusos
    const user = await one<{ id: number }>('SELECT id FROM users WHERE email = $1 OR username = $1', [ident])
    if (user) {
      await run(
        `INSERT INTO reset_requests (identifier, user_id, created_at)
         SELECT $1, $2, $3 WHERE NOT EXISTS (SELECT 1 FROM reset_requests WHERE user_id = $2 AND resolved_at IS NULL)`,
        [ident, user.id, isoNow()],
      )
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
  const row = await one<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [req.user!.id])
  if (!row || !(await verifyPassword(data.current, row.password_hash))) {
    return res.status(400).json({ error: 'A palavra-passe atual não está correta.', field: 'current' })
  }
  await run('UPDATE users SET password_hash = $1, updated_at = $2 WHERE id = $3', [await hashPassword(data.password), isoNow(), req.user!.id])
  await destroyUserSessions(req.user!.id, req.user!.sessionId)
  res.json({ ok: true })
})
