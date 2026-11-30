import { createApp } from './app.ts'
import { config } from './config.ts'
import { closeDb, ready } from './db.ts'
import { announceSetupToken } from './routes/auth.ts'

/**
 * Servidor Node (desenvolvimento, Docker, Render, servidor próprio).
 * No Vercel é usada a entrada server/vercel-entry.cjs.
 */
async function main() {
  await ready()
  await announceSetupToken()
  const server = createApp().listen(config.port, () => {
    const db = config.databaseUrl ? 'Postgres (DATABASE_URL)' : `PGlite em ${config.databasePath}`
    console.log(`Calendário de Advento Data CoLAB a correr em http://localhost:${config.port}  (base de dados: ${db})`)
  })

  // Encerramento limpo
  for (const sig of ['SIGINT', 'SIGTERM'] as const) {
    process.on(sig, () => {
      server.close(() => {
        closeDb().finally(() => process.exit(0))
      })
    })
  }
}

main().catch((e) => {
  console.error('Não foi possível arrancar:', e.message)
  process.exit(1)
})
