import { validateCvAssetId } from './cv-media';
import { randomUUID } from 'node:crypto';
import { getDb, initDatabase } from './db';

export type RecommendationLocale = 'en' | 'ru' | 'es';

export interface RecommendationInput {
  avatarAssetId?: string;
  authorProfileUrl?: string;
  relationship?: string;
  authorName: string;
  authorRole?: string | null;
  text: string;
  locale: RecommendationLocale;
  linkedinUrl: string;
  date?: string | null;
}

export interface Recommendation extends RecommendationInput {
  id: string;
  authorRole: string | null;
  date: string | null;
  visible: boolean;
  sortOrder: number;
  updatedAt: string;
  revision: number;
}

export class RecommendationValidationError extends Error {}

let recommendationsSchemaReady = false;

function ensureRecommendationsSchema(): void {
  if (recommendationsSchemaReady) {
    return;
  }
  initDatabase();
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS recommendations (
      id TEXT PRIMARY KEY,
      content_json TEXT NOT NULL CHECK (json_valid(content_json)),
      visible INTEGER NOT NULL DEFAULT 0 CHECK (visible IN (0, 1)),
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1
    );
    CREATE INDEX IF NOT EXISTS recommendations_public_order_idx
      ON recommendations(visible, sort_order, updated_at);
  `);
  recommendationsSchemaReady = true;
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function normalizeLinkedInUrl(rawValue: string): string {
  let url: URL;
  try {
    url = new URL(rawValue.trim());
  } catch {
    throw new RecommendationValidationError('Enter an absolute LinkedIn URL.');
  }
  const allowedHost = url.hostname === 'linkedin.com' || url.hostname === 'www.linkedin.com';
  if (
    url.protocol !== 'https:' ||
    !allowedHost ||
    url.username ||
    url.password ||
    (url.port && url.port !== '443')
  ) {
    throw new RecommendationValidationError(
      'The source link must be an HTTPS URL on linkedin.com.',
    );
  }
  return url.toString();
}

export function normalizeRecommendation(input: RecommendationInput): RecommendationInput {
  let avatarAssetId: string;
  try {
    avatarAssetId = input.avatarAssetId ? validateCvAssetId(input.avatarAssetId) : '';
  } catch {
    throw new RecommendationValidationError('Invalid author avatar.');
  }
  const authorProfileUrl = input.authorProfileUrl
    ? normalizeLinkedInUrl(input.authorProfileUrl)
    : '';
  if (authorProfileUrl && !new URL(authorProfileUrl).pathname.startsWith('/in/')) {
    throw new RecommendationValidationError('Use the author LinkedIn profile URL (/in/...).');
  }
  if (avatarAssetId && !authorProfileUrl) {
    throw new RecommendationValidationError('Add the author LinkedIn profile URL for the avatar.');
  }
  const relationship = input.relationship?.trim() ?? '';
  if (relationship.length > 240) {
    throw new RecommendationValidationError(
      'Working relationship must be 240 characters or fewer.',
    );
  }
  const authorName = input.authorName.normalize('NFKC').trim();
  const authorRole = input.authorRole?.normalize('NFKC').trim() || null;
  const text = input.text.normalize('NFKC').trim();
  const date = input.date?.trim() || null;
  if (!authorName || authorName.length > 140) {
    throw new RecommendationValidationError('Author name must contain 1–140 characters.');
  }
  if (authorRole && authorRole.length > 240) {
    throw new RecommendationValidationError('Role and company must be 240 characters or fewer.');
  }
  if (!text || text.length > 15000) {
    throw new RecommendationValidationError(
      'Recommendation text must contain 1–15,000 characters.',
    );
  }
  if (!['en', 'ru', 'es'].includes(input.locale)) {
    throw new RecommendationValidationError(
      'Choose English, Russian, or Spanish as the original language.',
    );
  }
  if (date && !validDate(date)) {
    throw new RecommendationValidationError('Date must be a real date in YYYY-MM-DD format.');
  }

  return {
    avatarAssetId,
    authorProfileUrl,
    relationship,
    authorName,
    authorRole,
    text,
    locale: input.locale,
    linkedinUrl: normalizeLinkedInUrl(input.linkedinUrl),
    date,
  };
}

interface RecommendationRow {
  id: string;
  content_json: string;
  visible: number;
  sort_order: number;
  updated_at: string;
  revision: number;
}

function decodeRow(row: RecommendationRow): Recommendation {
  const content = JSON.parse(row.content_json) as RecommendationInput;
  return {
    ...content,
    id: row.id,
    authorRole: content.authorRole ?? null,
    date: content.date ?? null,
    visible: row.visible === 1,
    sortOrder: row.sort_order,
    updatedAt: row.updated_at,
    revision: row.revision,
  };
}

function selectAll(): Recommendation[] {
  ensureRecommendationsSchema();
  const rows = getDb()
    .prepare(
      `SELECT id, content_json, visible, sort_order, updated_at, revision
    FROM recommendations ORDER BY sort_order ASC, updated_at DESC, id ASC`,
    )
    .all() as RecommendationRow[];
  return rows.map(decodeRow);
}

export function listPublishedRecommendations(): Recommendation[] {
  return selectAll().filter((recommendation) => recommendation.visible);
}

export function listAllRecommendations(): Recommendation[] {
  return selectAll();
}

function recordRevision(
  recommendation: Recommendation | null,
  id: string,
  actorEmail: string,
): void {
  getDb()
    .prepare(
      `INSERT INTO content_revisions
    (id, entity_type, entity_id, content_json, source_markdown, created_at, actor_email)
    VALUES (?, 'recommendation', ?, ?, NULL, ?, ?)`,
    )
    .run(
      randomUUID(),
      id,
      JSON.stringify(recommendation ? { ...recommendation } : { id, exists: false }),
      new Date().toISOString(),
      actorEmail,
    );
}

export function createRecommendation(
  input: RecommendationInput,
  actorEmail: string,
): Recommendation {
  ensureRecommendationsSchema();
  const normalized = normalizeRecommendation(input);
  const db = getDb();
  const create = db.transaction(() => {
    const id = randomUUID();
    recordRevision(null, id, actorEmail);
    const sortOrder =
      (
        db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max FROM recommendations').get() as {
          max: number;
        }
      ).max + 10;
    const updatedAt = new Date().toISOString();
    db.prepare(
      `INSERT INTO recommendations (id, content_json, visible, sort_order, updated_at, revision)
      VALUES (?, ?, 1, ?, ?, 1)`,
    ).run(id, JSON.stringify(normalized), sortOrder, updatedAt);
    return decodeRow(
      db
        .prepare(
          `SELECT id, content_json, visible, sort_order, updated_at, revision
      FROM recommendations WHERE id = ?`,
        )
        .get(id) as RecommendationRow,
    );
  });
  return create.immediate();
}

export function updateRecommendation(
  id: string,
  input: RecommendationInput,
  actorEmail: string,
): Recommendation {
  ensureRecommendationsSchema();
  const normalized = normalizeRecommendation(input);
  const db = getDb();
  const update = db.transaction(() => {
    const row = db
      .prepare(
        `SELECT id, content_json, visible, sort_order, updated_at, revision
      FROM recommendations WHERE id = ?`,
      )
      .get(id) as RecommendationRow | undefined;
    if (!row) {
      throw new RecommendationValidationError('Recommendation was not found.');
    }
    const previous = decodeRow(row);
    recordRevision(previous, id, actorEmail);
    const updatedAt = new Date().toISOString();
    db.prepare(
      `UPDATE recommendations SET content_json = ?, updated_at = ?, revision = revision + 1
      WHERE id = ?`,
    ).run(JSON.stringify(normalized), updatedAt, id);
    return decodeRow(
      db
        .prepare(
          `SELECT id, content_json, visible, sort_order, updated_at, revision
      FROM recommendations WHERE id = ?`,
        )
        .get(id) as RecommendationRow,
    );
  });
  return update.immediate();
}

export function setRecommendationVisibility(
  id: string,
  visible: boolean,
  actorEmail: string,
): Recommendation {
  ensureRecommendationsSchema();
  const db = getDb();
  const update = db.transaction(() => {
    const row = db
      .prepare(
        `SELECT id, content_json, visible, sort_order, updated_at, revision
      FROM recommendations WHERE id = ?`,
      )
      .get(id) as RecommendationRow | undefined;
    if (!row) {
      throw new RecommendationValidationError('Recommendation was not found.');
    }
    const previous = decodeRow(row);
    if (previous.visible === visible) {
      return previous;
    }
    recordRevision(previous, id, actorEmail);
    const updatedAt = new Date().toISOString();
    db.prepare(
      `UPDATE recommendations SET visible = ?, updated_at = ?, revision = revision + 1
      WHERE id = ?`,
    ).run(visible ? 1 : 0, updatedAt, id);
    return decodeRow(
      db
        .prepare(
          `SELECT id, content_json, visible, sort_order, updated_at, revision
      FROM recommendations WHERE id = ?`,
        )
        .get(id) as RecommendationRow,
    );
  });
  return update.immediate();
}

export function deleteRecommendation(id: string, actorEmail: string): void {
  ensureRecommendationsSchema();
  const db = getDb();
  const remove = db.transaction(() => {
    const row = db
      .prepare(
        `SELECT id, content_json, visible, sort_order, updated_at, revision
      FROM recommendations WHERE id = ?`,
      )
      .get(id) as RecommendationRow | undefined;
    if (!row) {
      throw new RecommendationValidationError('Recommendation was not found.');
    }
    recordRevision(decodeRow(row), id, actorEmail);
    db.prepare('DELETE FROM recommendations WHERE id = ?').run(id);
  });
  remove.immediate();
}

export function reorderRecommendations(ids: string[], actorEmail: string): Recommendation[] {
  ensureRecommendationsSchema();
  if (
    ids.length > 500 ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !/^[0-9a-f-]{36}$/i.test(id))
  ) {
    throw new RecommendationValidationError(
      'The order contains invalid or duplicate recommendation IDs.',
    );
  }
  const db = getDb();
  const reorder = db.transaction(() => {
    const existing = selectAll();
    if (existing.length !== ids.length || existing.some((item) => !ids.includes(item.id))) {
      throw new RecommendationValidationError('Refresh the list before saving its order.');
    }
    if (existing.every((item, index) => item.id === ids[index])) {
      return existing;
    }
    const now = new Date().toISOString();
    const update = db.prepare(
      'UPDATE recommendations SET sort_order = ?, updated_at = ?, revision = revision + 1 WHERE id = ?',
    );
    ids.forEach((id, index) => {
      const current = existing.find((item) => item.id === id);
      if (!current) {
        throw new RecommendationValidationError('Recommendation was not found.');
      }
      const newOrder = index * 10;
      if (current.sortOrder !== newOrder) {
        recordRevision(current, id, actorEmail);
        update.run(newOrder, now, id);
      }
    });
    return selectAll();
  });
  return reorder.immediate();
}
