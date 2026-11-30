import path from 'node:path'

/**
 * Configuração lida de variáveis de ambiente (ver .env.example).
 */
const env = process.env

/** A correr no Vercel (funções serverless). */
const isServerless = Boolean(env.VERCEL)
const isProd = env.NODE_ENV === 'production' || isServerless

function domains(): string[] {
  const raw = env.ALLOWED_EMAIL_DOMAINS ?? (isProd ? 'datacolab.pt' : '')
  if (raw.trim() === '*') return []
  return raw
    .split(',')
    .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean)
}

export const config = {
  port: Number(env.PORT ?? 3000),
  isProd,
  isServerless,
  /** Postgres (produção). No Vercel + Neon chega como DATABASE_URL ou POSTGRES_URL. */
  databaseUrl: env.DATABASE_URL || env.POSTGRES_URL || '',
  /** Sem DATABASE_URL (desenvolvimento): pasta da base de dados embebida PGlite. */
  databasePath: path.resolve(env.DATABASE_PATH ?? './data/pglite'),
  /** Fuso horário usado para decidir "que dia é hoje" nos registos e no desbloqueio. */
  timeZone: env.APP_TZ ?? 'Europe/Lisbon',
  /** Duração de uma sessão sem atividade. */
  sessionDays: Number(env.SESSION_DAYS ?? 7),
  /** Cookie só por HTTPS. Ligado por omissão em produção. */
  cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : isProd,
  /** Atrás de um proxy (Vercel, Render, Nginx…) para obter o IP real do visitante. */
  trustProxy: env.TRUST_PROXY ? env.TRUST_PROXY === 'true' : isServerless,
  /** Código opcional para a configuração inicial. Se faltar, é gerado, guardado e escrito no registo. */
  setupToken: env.SETUP_TOKEN,
  /** Apenas em desenvolvimento/testes: fixa a data/hora atual. */
  fakeNow: !isProd ? env.APP_FAKE_NOW : undefined,
  /**
   * Domínios de email aceites nas contas. Em produção, por omissão, só @datacolab.pt.
   * ALLOWED_EMAIL_DOMAINS=* aceita qualquer domínio.
   */
  allowedEmailDomains: domains(),
  staticDir: path.resolve(env.STATIC_DIR ?? './dist'),
}
