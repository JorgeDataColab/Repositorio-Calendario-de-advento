import path from 'node:path'

/**
 * Configuração lida de variáveis de ambiente (ver .env.example).
 */
const env = process.env

/** A correr no Vercel (funções serverless). */
const isServerless = Boolean(env.VERCEL)
const isProd = env.NODE_ENV === 'production' || isServerless

/** Procura o endereço do Postgres nas variáveis de ambiente (prefere ligações com pooling). */
function findDatabaseUrl(): string {
  if (env.DATABASE_URL) return env.DATABASE_URL
  if (env.POSTGRES_URL) return env.POSTGRES_URL
  const keys = Object.keys(env).filter(
    (k) => /(^|_)(DATABASE_URL|POSTGRES_URL)$/.test(k) && !/^TEST_/.test(k) && /^postgres(ql)?:\/\//.test(env[k] ?? ''),
  )
  keys.sort((a, b) => a.length - b.length)
  return keys.length ? env[keys[0]]! : ''
}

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
  /**
   * Postgres (produção). No Vercel + Neon chega como DATABASE_URL ou POSTGRES_URL,
   * ou com o prefixo escolhido ao ligar a base de dados (ex.: STORAGE_DATABASE_URL).
   */
  databaseUrl: findDatabaseUrl(),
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
  /** Data em que a janela do dia 1 abre (antecipada para 30 de novembro). */
  day1UnlockDate: /^\d{4}-\d{2}-\d{2}$/.test(env.DAY1_UNLOCK_DATE ?? '') ? env.DAY1_UNLOCK_DATE! : '2026-11-30',
  /** Dia em que o calendário encerra para os colaboradores (mostra a mensagem de encerramento). */
  closeDate: /^\d{4}-\d{2}-\d{2}$/.test(env.CLOSE_DATE ?? '') ? env.CLOSE_DATE! : '2026-12-29',
  /** Registo aberto: colaboradores criam a própria conta (sempre como colaborador). ALLOW_SIGNUP=false desliga. */
  allowSignup: env.ALLOW_SIGNUP !== 'false',
  staticDir: path.resolve(env.STATIC_DIR ?? './dist'),
}
