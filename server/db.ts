import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { config } from './config.ts'

/**
 * Base de dados SQLite (ficheiro único). As migrações são numeradas e
 * aplicadas uma única vez (PRAGMA user_version), por isso atualizar a
 * aplicação nunca apaga dados existentes.
 */

fs.mkdirSync(path.dirname(config.databasePath), { recursive: true })

export const db = new Database(config.databasePath)
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')
db.pragma('busy_timeout = 5000')

const MIGRATIONS: string[] = [
  // 1 — esquema inicial
  `
  CREATE TABLE users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT    NOT NULL,
    email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    username      TEXT    UNIQUE COLLATE NOCASE,
    password_hash TEXT    NOT NULL,
    role          TEXT    NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
    active        INTEGER NOT NULL DEFAULT 1,
    created_at    TEXT    NOT NULL,
    updated_at    TEXT    NOT NULL
  );

  -- Guardamos apenas o hash SHA-256 do token de sessão: uma fuga da base
  -- de dados não permite reutilizar sessões.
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
  -- "sessões" = linhas; "utilizadores únicos" = DISTINCT user_id.
  CREATE TABLE access_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id  TEXT    NOT NULL,
    date        TEXT    NOT NULL,   -- AAAA-MM-DD (fuso APP_TZ)
    time        TEXT    NOT NULL,   -- HH:MM:SS  (fuso APP_TZ)
    advent_day  INTEGER,            -- 1–24 em dezembro de 2026, senão NULL
    created_at  TEXT    NOT NULL,   -- ISO UTC
    UNIQUE (session_id, date)
  );
  CREATE INDEX idx_access_date ON access_log(date);
  CREATE INDEX idx_access_user ON access_log(user_id, date);

  CREATE TABLE door_opens (
    user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day       INTEGER NOT NULL CHECK (day BETWEEN 1 AND 24),
    opened_at TEXT    NOT NULL,
    PRIMARY KEY (user_id, day)
  );

  CREATE TABLE reset_requests (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    identifier  TEXT NOT NULL,
    user_id     INTEGER REFERENCES users(id) ON DELETE CASCADE,
    created_at  TEXT NOT NULL,
    resolved_at TEXT
  );
  `,
]

function migrate() {
  const current = db.pragma('user_version', { simple: true }) as number
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v])
      db.pragma(`user_version = ${v + 1}`)
    })()
  }
}
migrate()

export const isoNow = () => new Date().toISOString()
