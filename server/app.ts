import express, { type NextFunction, type Request, type Response } from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { config } from './config.ts'
import { ready } from './db.ts'
import { loadSession, sameOriginGuard } from './lib/auth.ts'
import { adminRouter } from './routes/admin.ts'
import { announceSetupToken, authRouter } from './routes/auth.ts'
import { calendarRouter } from './routes/calendar.ts'

/**
 * Aplicação Express: API (/api/*) e, fora do Vercel, também os ficheiros do
 * calendário (dist/). Usada pelo servidor Node (server/index.ts) e pela
 * função do Vercel (server/vercel-entry.cjs).
 */
export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
}

let announced = false

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  if (config.trustProxy) app.set('trust proxy', true)

  app.use((_req, res, next) => {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v)
    if (config.cookieSecure) res.setHeader('Strict-Transport-Security', 'max-age=31536000')
    next()
  })

  // ---------- API ----------
  const api = express.Router()
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })
  api.get('/health', async (_req, res) => {
    try {
      await ready()
      res.json({ ok: true, database: 'ok' })
    } catch (e) {
      // Diagnóstico sem expor segredos: só os NOMES das variáveis relacionadas com a base de dados
      const dbVars = Object.keys(process.env)
        .filter((k) => /DATABASE|POSTGRES|^PG|NEON/i.test(k))
        .sort()
      res.status(503).json({
        ok: false,
        database: (e as Error).message,
        environment: process.env.VERCEL_ENV ?? (config.isProd ? 'production' : 'development'),
        databaseVariablesFound: dbVars,
      })
    }
  })
  // Liga à base de dados (e aplica migrações) antes de qualquer pedido
  api.use(async (_req, res, next) => {
    try {
      await ready()
      if (!announced) {
        announced = true
        announceSetupToken().catch(() => {})
      }
      next()
    } catch (e) {
      console.error('Base de dados indisponível:', (e as Error).message)
      res.status(503).json({
        error: config.databaseUrl
          ? 'Não foi possível ligar à base de dados. Tenta novamente dentro de momentos.'
          : 'A base de dados ainda não está configurada: falta a variável DATABASE_URL. No Vercel, liga uma base de dados em Storage → Neon e faz Redeploy.',
      })
    }
  })
  api.use(express.json({ limit: '20kb' }))
  api.use(sameOriginGuard)
  api.use(loadSession)
  api.use(authRouter)
  api.use(calendarRouter)
  api.use('/admin', adminRouter)
  api.use((_req, res) => res.status(404).json({ error: 'Não encontrado.' }))
  // Erros inesperados: nunca expor detalhes internos
  api.use((err: Error & { type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Pedido inválido.' })
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Pedido demasiado grande.' })
    console.error(err)
    res.status(500).json({ error: 'Ocorreu um erro inesperado. Tenta novamente.' })
  })
  app.use('/api', api)

  // ---------- Frontend (SPA), só fora do Vercel (lá é servido pela CDN) ----------
  if (!config.isServerless && fs.existsSync(config.staticDir)) {
    app.use('/assets', express.static(path.join(config.staticDir, 'assets'), { maxAge: '1y', immutable: true }))
    app.use(express.static(config.staticDir, { index: false, maxAge: '1h' }))
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache')
      res.sendFile(path.join(config.staticDir, 'index.html'))
    })
  }

  return app
}
