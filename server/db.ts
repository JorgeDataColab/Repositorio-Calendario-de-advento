import fs from 'node:fs'
import path from 'node:path'
import { config } from './config.ts'

/**
 * Base de dados PostgreSQL.
 *
 * - Produção (Vercel, Render, servidor próprio): Postgres indicado em
 *   DATABASE_URL / POSTGRES_URL — por exemplo Neon, ligado pelo Vercel.
 * - Desenvolvimento sem Postgres instalado: PGlite (Postgres embebido),
 *   guardado na pasta DATABASE_PATH. Mesmo SQL, mesmo comportamento.
 *
 * As migrações são numeradas e aplicadas uma única vez (tabela
 * schema_migrations, com lock), por isso atualizar a aplicação nunca
 * apaga dados.
 */

type Row = Record<string, unknown>
interface Driver {
  query(sql: string, params: unknown[]): Promise<{ rows: Row[]; rowCount: number }>
  exec(sql: string): Promise<void>
  close(): Promise<void>
}

async function createDriver(): Promise<Driver> {
  if (config.databaseUrl) {
    const { default: pg } = await import('pg')
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(config.databaseUrl)
    const pool = new pg.Pool({
      connectionString: config.databaseUrl,
      max: config.isServerless ? 3 : 10,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      ssl: local || /sslmode=disable/.test(config.databaseUrl) ? undefined : { rejectUnauthorized: false },
    })
    return {
      async query(sql, params) {
        const r = await pool.query(sql, params)
        return { rows: r.rows, rowCount: r.rowCount ?? 0 }
      },
      async exec(sql) {
        await pool.query(sql)
      },
      close: () => pool.end(),
    }
  }

  if (config.isServerless) {
    throw new Error('DATABASE_URL não está definido: liga uma base de dados Postgres (ex.: Neon) ao projeto no Vercel.')
  }
  // Desenvolvimento: Postgres embebido (PGlite) numa pasta local
  const { PGlite } = await import('@electric-sql/pglite')
  fs.mkdirSync(path.dirname(config.databasePath), { recursive: true })
  const db = new PGlite(config.databasePath)
  return {
    async query(sql, params) {
      const r = await db.query<Row>(sql, params)
      return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length }
    },
    async exec(sql) {
      await db.exec(sql)
    },
    close: () => db.close(),
  }
}

const MIGRATIONS: string[] = [
  // 1 — esquema inicial
  `
  CREATE TABLE users (
    id            SERIAL PRIMARY KEY,
    name          TEXT    NOT NULL,
    email         TEXT    NOT NULL UNIQUE,      -- sempre em minúsculas
    username      TEXT    UNIQUE,               -- sempre em minúsculas
    password_hash TEXT    NOT NULL,
    role          TEXT    NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
    active        INTEGER NOT NULL DEFAULT 1,
    created_at    TEXT    NOT NULL,
    updated_at    TEXT    NOT NULL
  );

  -- Guarda-se apenas o hash SHA-256 do token de sessão.
  CREATE TABLE sessions (
    id           TEXT PRIMARY KEY,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at   TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    expires_at   TEXT NOT NULL,
    ip           TEXT,
    user_agent   TEXT
  );
  CREATE INDEX idx_sessions_user ON sessions(user_id);

  -- Registo de entradas (check-in): uma linha por sessão e por dia.
  CREATE TABLE access_log (
    id          SERIAL PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id  TEXT    NOT NULL,
    date        TEXT    NOT NULL,   -- AAAA-MM-DD (fuso APP_TZ)
    time        TEXT    NOT NULL,   -- HH:MM:SS  (fuso APP_TZ)
    advent_day  INTEGER,            -- 1–24 em dezembro de 2026, senão NULL
    created_at  TEXT    NOT NULL,
    UNIQUE (session_id, date)
  );
  CREATE INDEX idx_access_date ON access_log(date);
  CREATE INDEX idx_access_user ON access_log(user_id, date);

  -- Cards abertas. «Reiniciar» só as volta a fechar visualmente (closed_at):
  -- o registo, e os pontos da classificação, mantêm-se.
  CREATE TABLE door_opens (
    user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day       INTEGER NOT NULL CHECK (day BETWEEN 1 AND 24),
    opened_at TEXT    NOT NULL,
    closed_at TEXT,
    PRIMARY KEY (user_id, day)
  );

  CREATE TABLE reset_requests (
    id          SERIAL PRIMARY KEY,
    identifier  TEXT NOT NULL,
    user_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
    created_at  TEXT NOT NULL,
    resolved_at TEXT
  );

  -- Limite de tentativas de login (partilhado entre todas as instâncias)
  CREATE TABLE login_attempts (
    key      TEXT PRIMARY KEY,
    count    INTEGER NOT NULL,
    first_at BIGINT  NOT NULL
  );

  -- Definições internas (ex.: código da configuração inicial)
  CREATE TABLE app_settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  // 2 — registo próprio dos colaboradores: guarda a origem da conta
  `
  ALTER TABLE users ADD COLUMN signup TEXT NOT NULL DEFAULT 'admin' CHECK (signup IN ('admin','self','setup'));
  UPDATE users SET signup = 'setup' WHERE id = (SELECT MIN(id) FROM users WHERE role = 'admin');
  `,
  // 3 — o calendário passa a ter 26 janelas (1 a 26 de dezembro)
  `
  ALTER TABLE door_opens DROP CONSTRAINT IF EXISTS door_opens_day_check;
  ALTER TABLE door_opens ADD CONSTRAINT door_opens_day_check CHECK (day BETWEEN 1 AND 26);
  `,
  // 4 — volta a 24 janelas: remove eventuais aberturas dos dias 25/26 (ex.: modo demo)
  `
  DELETE FROM door_opens WHERE day > 24;
  ALTER TABLE door_opens DROP CONSTRAINT IF EXISTS door_opens_day_check;
  ALTER TABLE door_opens ADD CONSTRAINT door_opens_day_check CHECK (day BETWEEN 1 AND 24);
  `,
]

let driver: Driver | null = null

async function migrate(d: Driver) {
  await d.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)`)
  // Lock para que duas instâncias a arrancar ao mesmo tempo não migrem em duplicado
  await d.query('SELECT pg_advisory_lock(727274)', [])
  try {
    const { rows } = await d.query('SELECT COALESCE(MAX(version), 0)::int AS v FROM schema_migrations', [])
    for (let v = Number(rows[0].v); v < MIGRATIONS.length; v++) {
      await d.exec(`BEGIN; ${MIGRATIONS[v]}; INSERT INTO schema_migrations (version, applied_at) VALUES (${v + 1}, '${isoNow()}'); COMMIT;`)
    }
  } catch (e) {
    await d.exec('ROLLBACK').catch(() => {})
    throw e
  } finally {
    await d.query('SELECT pg_advisory_unlock(727274)', [])
  }
}

let readyPromise: Promise<void> | null = null
/** Liga à base de dados e aplica migrações (uma vez por instância). */
export function ready(): Promise<void> {
  readyPromise ??= (async () => {
    const d = await createDriver()
    await migrate(d)
    driver = d
  })().catch((e) => {
    readyPromise = null
    throw e
  })
  return readyPromise
}

function d(): Driver {
  if (!driver) throw new Error('Base de dados não inicializada')
  return driver
}

/** Todas as linhas. Parâmetros posicionais: $1, $2… */
export async function all<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await d().query(sql, params)).rows as T[]
}
/** Primeira linha (ou undefined). */
export async function one<T = Row>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  return (await d().query(sql, params)).rows[0] as T | undefined
}
/** Comando sem resultado; devolve o número de linhas afetadas. */
export async function run(sql: string, params: unknown[] = []): Promise<number> {
  return (await d().query(sql, params)).rowCount
}

export async function closeDb() {
  await driver?.close()
  driver = null
  readyPromise = null
}

export const isoNow = () => new Date().toISOString()

/** Erro de violação de unicidade do Postgres (email ou nome de utilizador repetido). */
export function uniqueViolation(err: unknown): 'email' | 'username' | null {
  const e = err as { code?: string; constraint?: string; message?: string }
  if (e?.code !== '23505' && !/unique/i.test(String(e?.message))) return null
  const where = `${e.constraint ?? ''} ${e.message ?? ''}`
  if (where.includes('username')) return 'username'
  if (where.includes('email')) return 'email'
  return null
}
