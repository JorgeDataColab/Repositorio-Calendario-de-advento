import crypto from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import { config } from '../config.ts'
import { db, isoNow } from '../db.ts'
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

export function createSession(res: Response, req: Request, userId: number) {
  const token = crypto.randomBytes(32).toString('base64url')
  const t = isoNow()
  db.prepare(
    `INSERT INTO sessions (id, user_id, created_at, last_seen_at, expires_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(sha256(token), userId, t, t, expiryFromNow(), req.ip ?? null, String(req.headers['user-agent'] ?? '').slice(0, 300))
  setCookie(res, token)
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

export function destroySession(req: Request, res: Response) {
  if (req.user) db.prepare('DELETE FROM sessions WHERE id = ?').run(req.user.sessionId)
  res.clearCookie(COOKIE, { path: '/' })
}

export function destroyUserSessions(userId: number, exceptSessionId?: string) {
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND id IS NOT ?').run(userId, exceptSessionId ?? null)
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie
  if (!header) return undefined
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim())
  }
  return undefined
}

/** Middleware global: identifica o utilizador a partir do cookie (se houver). */
export function loadSession(req: Request, res: Response, next: NextFunction) {
  const token = readCookie(req, COOKIE)
  if (!token || token.length > 100) return next()
  const id = sha256(token)
  const row = db
    .prepare(
      `SELECT s.id AS sid, s.expires_at, s.last_seen_at, u.id, u.name, u.email, u.username, u.role, u.active
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    )
    .get(id) as
    | { sid: string; expires_at: string; last_seen_at: string; id: number; name: string; email: string; username: string | null; role: Role; active: number }
    | undefined

  if (!row || row.expires_at < isoNow() || !row.active) {
    if (row) db.prepare('DELETE FROM sessions WHERE id = ?').run(id)
    res.clearCookie(COOKIE, { path: '/' })
    return next()
  }

  // Renovação deslizante, no máximo uma escrita por hora.
  if (Date.now() - Date.parse(row.last_seen_at) > 3_600_000) {
    db.prepare('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?').run(isoNow(), expiryFromNow(), id)
    setCookie(res, token)
  }

  req.user = { id: row.id, name: row.name, email: row.email, username: row.username, role: row.role, sessionId: row.sid }
  next()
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
      if (o.host !== req.headers.host) return res.status(403).json({ error: 'Origem não permitida.' })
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
 * Limite de tentativas de login (por IP e por identificador), para travar
 * ataques de força bruta: 8 falhas em 15 minutos bloqueiam temporariamente.
 */
const attempts = new Map<string, { count: number; first: number }>()
const WINDOW = 15 * 60_000
const MAX = 8

export function isRateLimited(keys: string[]): boolean {
  const t = Date.now()
  return keys.some((k) => {
    const a = attempts.get(k)
    if (!a) return false
    if (t - a.first > WINDOW) {
      attempts.delete(k)
      return false
    }
    return a.count >= MAX
  })
}

export function recordFailure(keys: string[]) {
  const t = Date.now()
  for (const k of keys) {
    const a = attempts.get(k)
    if (!a || t - a.first > WINDOW) attempts.set(k, { count: 1, first: t })
    else a.count++
  }
}

export function clearFailures(keys: string[]) {
  keys.forEach((k) => attempts.delete(k))
}
