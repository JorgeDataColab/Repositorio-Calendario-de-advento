import crypto from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import { config } from '../config.ts'
import { isoNow, one, run } from '../db.ts'
import type { Me, Role } from '../../shared/types.ts'

/**
 * Sessões autenticadas por cookie httpOnly.
 * - o token (256 bits aleatórios) só existe no browser;
 * - na base de dados guarda-se apenas o seu hash SHA-256;
 * - a sessão expira após SESSION_DAYS sem atividade;
 * - desativar uma conta ou mudar-lhe a palavra-passe termina as suas sessões.
 */

export const COOKIE = 'advento_sid'

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex')

export interface AuthedUser extends Me {
  sessionId: string
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthedUser
  }
}

function expiryFromNow() {
  return new Date(Date.now() + config.sessionDays * 86_400_000).toISOString()
}

export async function createSession(res: Response, req: Request, userId: number) {
  const token = crypto.randomBytes(32).toString('base64url')
  const t = isoNow()
  await run(
    `INSERT INTO sessions (id, user_id, created_at, last_seen_at, expires_at, ip, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [sha256(token), userId, t, t, expiryFromNow(), req.ip ?? null, String(req.headers['user-agent'] ?? '').slice(0, 300)],
  )
  setCookie(res, token)
  void housekeeping()
}

function setCookie(res: Response, token: string) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: config.sessionDays * 86_400_000,
  })
}

export async function destroySession(req: Request, res: Response) {
  if (req.user) await run('DELETE FROM sessions WHERE id = $1', [req.user.sessionId])
  res.clearCookie(COOKIE, { path: '/' })
}

export async function destroyUserSessions(userId: number, exceptSessionId?: string) {
  await run('DELETE FROM sessions WHERE user_id = $1 AND id IS DISTINCT FROM $2', [userId, exceptSessionId ?? null])
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie
  if (!header) return undefined
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim())
      } catch {
        return undefined
      }
    }
  }
  return undefined
}

/** Middleware global: identifica o utilizador a partir do cookie (se houver). */
export async function loadSession(req: Request, res: Response, next: NextFunction) {
  try {
    const token = readCookie(req, COOKIE)
    if (!token || token.length > 100) return next()
    const id = sha256(token)
    const row = await one<{
      sid: string
      expires_at: string
      last_seen_at: string
      id: number
      name: string
      email: string
      username: string | null
      role: Role
      active: number
    }>(
      `SELECT s.id AS sid, s.expires_at, s.last_seen_at, u.id, u.name, u.email, u.username, u.role, u.active
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1`,
      [id],
    )

    if (!row || row.expires_at < isoNow() || !row.active) {
      if (row) await run('DELETE FROM sessions WHERE id = $1', [id])
      res.clearCookie(COOKIE, { path: '/' })
      return next()
    }

    // Renovação deslizante, no máximo uma escrita por hora.
    if (Date.now() - Date.parse(row.last_seen_at) > 3_600_000) {
      await run('UPDATE sessions SET last_seen_at = $1, expires_at = $2 WHERE id = $3', [isoNow(), expiryFromNow(), id])
      setCookie(res, token)
    }

    req.user = { id: row.id, name: row.name, email: row.email, username: row.username, role: row.role, sessionId: row.sid }
    next()
  } catch (e) {
    next(e)
  }
}

export function requireUser(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Sessão inválida ou expirada. Inicia sessão novamente.' })
  next()
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Sessão inválida ou expirada. Inicia sessão novamente.' })
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Acesso reservado a administradores.' })
  next()
}

export function publicUser(u: AuthedUser | Me): Me {
  return { id: u.id, name: u.name, email: u.email, username: u.username, role: u.role }
}

/**
 * Proteção CSRF: pedidos que alteram dados têm de vir da mesma origem
 * (cabeçalho Origin/Referer) e com corpo JSON. Juntamente com o cookie
 * SameSite=Lax, impede que outro site atue em nome do utilizador.
 */
export function sameOriginGuard(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  const origin = req.headers.origin ?? req.headers.referer
  if (origin) {
    try {
      const o = new URL(origin)
      const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '')
      if (o.host !== host && o.host !== req.headers.host) return res.status(403).json({ error: 'Origem não permitida.' })
    } catch {
      return res.status(403).json({ error: 'Origem não permitida.' })
    }
  }
  if (req.method !== 'DELETE' && !req.is('application/json')) {
    return res.status(415).json({ error: 'Pedido inválido.' })
  }
  next()
}

/**
 * Limite de tentativas falhadas (guardado na base de dados, partilhado por
 * todas as instâncias do servidor). Janela de 15 minutos.
 *
 * Os limites são pensados para uma empresa em que muitas pessoas saem para a
 * internet pelo mesmo IP (escritório, VPN):
 *  - mesma pessoa a partir do mesmo IP: 8 falhas;
 *  - mesma conta, de qualquer IP: 30 falhas (trava ataques distribuídos);
 *  - mesmo IP, para todas as contas: 100 falhas (só trava abusos massivos).
 * Assim, os enganos de um colega nunca bloqueiam os restantes.
 */
const WINDOW = 15 * 60_000

export interface Limit {
  key: string
  max: number
}

export function loginLimits(ip: string | undefined, identifier: string): Limit[] {
  const ipKey = ip ?? 'sem-ip'
  return [
    { key: `ipid:${ipKey}:${identifier}`, max: 8 },
    { key: `id:${identifier}`, max: 30 },
    { key: `ip:${ipKey}`, max: 100 },
  ]
}

export async function isRateLimited(limits: Limit[]): Promise<boolean> {
  for (const l of limits) {
    const row = await one<{ count: number; first_at: string }>('SELECT count, first_at FROM login_attempts WHERE key = $1', [l.key])
    if (row && Date.now() - Number(row.first_at) <= WINDOW && row.count >= l.max) return true
  }
  return false
}

export async function recordFailure(limits: Limit[]) {
  const t = Date.now()
  for (const l of limits) {
    await run(
      `INSERT INTO login_attempts (key, count, first_at) VALUES ($1, 1, $2)
       ON CONFLICT (key) DO UPDATE SET
         count    = CASE WHEN $2 - login_attempts.first_at > $3 THEN 1 ELSE login_attempts.count + 1 END,
         first_at = CASE WHEN $2 - login_attempts.first_at > $3 THEN $2 ELSE login_attempts.first_at END`,
      [l.key, t, WINDOW],
    )
  }
}

/** Depois de um login certo, limpa só os contadores dessa pessoa (não os do IP). */
export async function clearFailures(limits: Limit[]) {
  for (const l of limits) if (!l.key.startsWith('ip:')) await run('DELETE FROM login_attempts WHERE key = $1', [l.key])
}

/** Limpeza ocasional: sessões expiradas e contadores antigos. */
async function housekeeping() {
  if (Math.random() > 0.05) return
  try {
    await run('DELETE FROM sessions WHERE expires_at < $1', [isoNow()])
    await run('DELETE FROM login_attempts WHERE first_at < $1', [Date.now() - WINDOW])
  } catch {
    /* não crítico */
  }
}
