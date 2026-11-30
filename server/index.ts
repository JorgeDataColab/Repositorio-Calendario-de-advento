import express, { type NextFunction, type Request, type Response } from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { config } from './config.ts'
import { db } from './db.ts'
import { loadSession, sameOriginGuard } from './lib/auth.ts'
import { adminRouter } from './routes/admin.ts'
import { authRouter, initSetupToken } from './routes/auth.ts'
import { calendarRouter } from './routes/calendar.ts'

/**
 * Servidor da aplicação: API (/api/*) + ficheiros do calendário (dist/).
 */
const app = express()
app.disable('x-powered-by')
if (config.trustProxy) app.set('trust proxy', 1)

// Cabeçalhos de segurança
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  )
  if (config.cookieSecure) res.setHeader('Strict-Transport-Security', 'max-age=31536000')
  next()
})

// ---------- API ----------
const api = express.Router()
api.use(express.json({ limit: '20kb' }))
api.use(sameOriginGuard)
api.use(loadSession)
api.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  next()
})
api.get('/health', (_req, res) => res.json({ ok: true }))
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

// ---------- Frontend (SPA) ----------
if (fs.existsSync(config.staticDir)) {
  app.use(express.static(config.staticDir, { index: false, maxAge: '1y', immutable: true }))
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache')
    res.sendFile(path.join(config.staticDir, 'index.html'))
  })
}

initSetupToken()

const server = app.listen(config.port, () => {
  console.log(`Calendário de Advento a correr em http://localhost:${config.port}  (base de dados: ${config.databasePath})`)
})

// Encerramento limpo: fecha a base de dados sem perder escritas
for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    server.close(() => {
      db.close()
      process.exit(0)
    })
  })
}
