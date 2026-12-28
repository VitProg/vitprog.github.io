import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import Database from 'better-sqlite3';

export type SiteDatabase = InstanceType<typeof Database>;

const globalDatabase = globalThis as typeof globalThis & {
  __vikbiteDatabase?: SiteDatabase;
};

function databasePath(): string {
  if (process.env.DATABASE_PATH) {
    return resolve(process.env.DATABASE_PATH);
  }
  if (process.env.NODE_ENV === 'production') {
    return '/data/vikbite.sqlite';
  }
  return resolve(process.cwd(), 'data/vikbite.sqlite');
}

export function getDb(): SiteDatabase {
  if (globalDatabase.__vikbiteDatabase) {
    return globalDatabase.__vikbiteDatabase;
  }

  const filePath = databasePath();
  mkdirSync(dirname(filePath), { recursive: true });

  const db = new Database(filePath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');

  globalDatabase.__vikbiteDatabase = db;
  return db;
}

export function initDatabase(): void {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS data_migrations (
      id TEXT PRIMARY KEY,
      completed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cv_documents (
      id TEXT PRIMARY KEY CHECK (id = 'main'),
      schema_version INTEGER NOT NULL,
      content_json TEXT NOT NULL CHECK (json_valid(content_json)),
      updated_at TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS cv_sources (
      locale TEXT PRIMARY KEY CHECK (locale IN ('en', 'ru', 'es')),
      source_markdown TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS content_revisions (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      content_json TEXT NOT NULL CHECK (json_valid(content_json)),
      source_markdown TEXT,
      created_at TEXT NOT NULL,
      actor_email TEXT
    );

    CREATE INDEX IF NOT EXISTS content_revisions_entity_idx
      ON content_revisions(entity_type, entity_id, created_at DESC);
  `);
}
