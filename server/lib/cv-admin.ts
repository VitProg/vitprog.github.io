import { createHash, randomUUID } from 'node:crypto';
import { getDb } from './db';
import { restoreCvSnapshot, type CvLocaleProjection, type Locale } from './cv';

const PREVIEW_TTL_MS = 15 * 60 * 1000;

export interface CvRevisionSummary {
  id: string;
  actorEmail: string | null;
  createdAt: string;
}

export interface StoredCvPreview {
  id: string;
  locale: Locale;
  projection: CvLocaleProjection;
  createdAt: number;
  expiresAt: number;
}

export function initCvAdminTables(): void {
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS cv_previews (
      id TEXT PRIMARY KEY,
      actor_email TEXT NOT NULL,
      locale TEXT NOT NULL CHECK (locale IN ('en', 'ru', 'es')),
      projection_json TEXT NOT NULL CHECK (json_valid(projection_json)),
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS cv_previews_expiry_idx ON cv_previews(expires_at);
    CREATE TABLE IF NOT EXISTS cv_import_previews (
      id TEXT PRIMARY KEY,
      actor_email TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      expected_revision INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      consumed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS cv_import_previews_expiry_idx ON cv_import_previews(expires_at);
  `);
  const columns = getDb().prepare('PRAGMA table_info(cv_import_previews)').all() as Array<{
    name: string;
  }>;
  if (!columns.some((column) => column.name === 'expected_revision')) {
    getDb().exec(
      'ALTER TABLE cv_import_previews ADD COLUMN expected_revision INTEGER NOT NULL DEFAULT 0',
    );
  }
}

export function cvUploadFingerprint(parts: Array<{ locale: Locale; markdown: string }>): string {
  const hash = createHash('sha256');
  for (const part of [...parts].sort((a, b) => a.locale.localeCompare(b.locale))) {
    hash.update(part.locale).update('\0').update(part.markdown).update('\0');
  }
  return hash.digest('hex');
}

/** Bind visual-editor previews to the exact validated field projection, not its Markdown rendering. */
export function cvEditorFingerprint(locale: Locale, projectionJson: string): string {
  return createHash('sha256')
    .update('cv-editor-v1\0')
    .update(locale)
    .update('\0')
    .update(projectionJson)
    .digest('hex');
}

export function storeCvImportPreview(
  actorEmail: string,
  contentHash: string,
  expectedRevision: number,
): string {
  initCvAdminTables();
  const now = Date.now();
  const id = randomUUID();
  getDb()
    .prepare('DELETE FROM cv_import_previews WHERE expires_at <= ? OR consumed_at IS NOT NULL')
    .run(now);
  getDb()
    .prepare(
      `INSERT INTO cv_import_previews(id, actor_email, content_hash, expected_revision, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(id, actorEmail, contentHash, expectedRevision, now, now + PREVIEW_TTL_MS);
  return id;
}

export function consumeCvImportPreview(
  id: string,
  actorEmail: string,
  contentHash: string,
  currentRevision: number,
): boolean {
  initCvAdminTables();
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return false;
  }
  const result = getDb()
    .prepare(
      `UPDATE cv_import_previews SET consumed_at = ?
    WHERE id = ? AND actor_email = ? AND content_hash = ? AND expected_revision = ? AND expires_at > ? AND consumed_at IS NULL`,
    )
    .run(Date.now(), id, actorEmail, contentHash, currentRevision, Date.now());
  return result.changes === 1;
}

export function storeCvPreview(
  actorEmail: string,
  locale: Locale,
  projection: CvLocaleProjection,
): string {
  initCvAdminTables();
  const now = Date.now();
  const id = randomUUID();
  const db = getDb();
  db.prepare('DELETE FROM cv_previews WHERE expires_at <= ?').run(now);
  db.prepare(
    `INSERT INTO cv_previews(id, actor_email, locale, projection_json, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, actorEmail, locale, JSON.stringify(projection), now, now + PREVIEW_TTL_MS);
  return id;
}

export function getCvPreview(id: string, actorEmail: string): StoredCvPreview | null {
  initCvAdminTables();
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return null;
  }
  const now = Date.now();
  const row = getDb()
    .prepare(
      `SELECT id, locale, projection_json AS projectionJson,
      created_at AS createdAt, expires_at AS expiresAt
    FROM cv_previews WHERE id = ? AND actor_email = ? AND expires_at > ?`,
    )
    .get(id, actorEmail, now) as
    | {
        id: string;
        locale: Locale;
        projectionJson: string;
        createdAt: number;
        expiresAt: number;
      }
    | undefined;
  return row ? { ...row, projection: JSON.parse(row.projectionJson) as CvLocaleProjection } : null;
}

export function listCvRevisions(limit = 20): CvRevisionSummary[] {
  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 20);
  return getDb()
    .prepare(
      `SELECT id, actor_email AS actorEmail, created_at AS createdAt
    FROM content_revisions WHERE entity_type = 'cv' AND entity_id = 'main'
    ORDER BY created_at DESC, rowid DESC LIMIT ?`,
    )
    .all(safeLimit) as CvRevisionSummary[];
}

export function restoreCvRevision(revisionId: string, actorEmail: string): void {
  if (!/^[0-9a-f-]{36}$/i.test(revisionId)) {
    throw new Error('Revision was not found.');
  }
  const db = getDb();
  db.transaction(() => {
    const row = db
      .prepare(
        `SELECT content_json AS contentJson, source_markdown AS sourceMarkdown
    FROM content_revisions WHERE id = ? AND entity_type = 'cv' AND entity_id = 'main'`,
      )
      .get(revisionId) as { contentJson: string; sourceMarkdown: string | null } | undefined;
    if (!row) {
      throw new Error('Revision was not found.');
    }
    if (!row.sourceMarkdown) {
      throw new Error('Revision does not contain restorable Markdown sources.');
    }
    let sources: Record<Locale, string>;
    try {
      sources = JSON.parse(row.sourceMarkdown) as Record<Locale, string>;
    } catch {
      throw new Error('Revision sources are invalid.');
    }
    if (
      !sources ||
      ![sources.en, sources.ru, sources.es].every(
        (source) => typeof source === 'string' && source.trim(),
      )
    ) {
      throw new Error('Revision does not contain all three locale sources.');
    }
    restoreCvSnapshot(row.contentJson, sources, actorEmail);
  }).immediate();
}
