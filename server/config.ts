import path from 'node:path'

/**
 * Configuração lida de variáveis de ambiente (ver .env.example).
 */
const env = process.env

export const config = {
  port: Number(env.PORT ?? 3000),
  isProd: env.NODE_ENV === 'production',
  /** Ficheiro SQLite. Em produção deve estar num volume persistente (ex.: /data). */
  databasePath: path.resolve(env.DATABASE_PATH ?? './data/advento.db'),
  /** Fuso horário usado para decidir "que dia é hoje" nos registos e no desbloqueio. */
  timeZone: env.APP_TZ ?? 'Europe/Lisbon',
  /** Duração de uma sessão sem atividade. */
  sessionDays: Number(env.SESSION_DAYS ?? 7),
  /** Cookie só por HTTPS. Ligado por omissão em produção. */
  cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production',
  /** Atrás de um proxy (Render, Railway, Fly, Nginx…) para obter o IP real. */
  trustProxy: env.TRUST_PROXY === 'true',
  /** Token opcional para a configuração inicial. Se faltar, é gerado e mostrado no registo do servidor. */
  setupToken: env.SETUP_TOKEN,
  /** Apenas fora de produção: fixa a data/hora atual (testes). */
  fakeNow: env.NODE_ENV !== 'production' ? env.APP_FAKE_NOW : undefined,
  /** Domínios de email aceites nas contas (ex.: datacolab.pt). Vazio = qualquer domínio. */
  allowedEmailDomains: (env.ALLOWED_EMAIL_DOMAINS ?? '')
    .split(',')
    .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean),
  staticDir: path.resolve(env.STATIC_DIR ?? './dist'),
}
