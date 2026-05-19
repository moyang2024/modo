import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { logger } from "./logger.js";

dotenv.config();

const dbPath = process.env.DATABASE_PATH || "./data/modo.sqlite";
const dir = path.dirname(dbPath);

if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

const db = new Database(dbPath);

db.pragma("journal_mode = WAL");
db.pragma("synchronous = NORMAL");
db.pragma("foreign_keys = ON");
db.pragma("cache_size = -64000");
db.pragma("busy_timeout = 5000");
db.pragma("temp_store = MEMORY");
db.pragma("mmap_size = 268435456");

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    avatar TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS todos (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    text TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    priority TEXT NOT NULL CHECK(priority IN ('low', 'mid', 'high')),
    date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_todos_user_date ON todos(user_id, date);

  CREATE TABLE IF NOT EXISTS email_verifications (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    code TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_ev_email ON email_verifications(email);

  CREATE TABLE IF NOT EXISTS changelogs (
    id TEXT PRIMARY KEY,
    version TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`;

db.exec(SCHEMA);

export function getDb(): Database.Database {
  return db;
}

export function run(sql: string, params?: unknown[]): Database.RunResult {
  const stmt = db.prepare(sql);
  return stmt.run(...(params ?? []));
}

export function get<T>(sql: string, params?: unknown[]): T | undefined {
  const stmt = db.prepare(sql);
  return stmt.get(...(params ?? [])) as T | undefined;
}

export function all<T>(sql: string, params?: unknown[]): T[] {
  const stmt = db.prepare(sql);
  return stmt.all(...(params ?? [])) as T[];
}

export function transaction<T>(fn: () => T): T {
  return db.transaction(fn)();
}

export function initDatabase(): void {
  logger.info("Database initialized (better-sqlite3 + WAL)");
}
