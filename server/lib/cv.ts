import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { CvDocument, CvLocaleProjection, Locale } from '../../app/types/content';
import { isLocale, locales } from './content-locales';
import { parseExperienceForMigration, parseLocaleMarkdown } from './cv-markdown';
import { parseStoredDocument, project, validateProjection } from './cv-validation';
import { getDb, initDatabase } from './db';

export type { CvDocument, CvLocaleProjection, Locale } from '../../app/types/content';

export { isLocale } from './content-locales';

type LocalizedCv = Omit<CvLocaleProjection, 'locale' | 'schemaVersion'>;
export interface ImportPreview {
  ok: boolean;
  errors: string[];
  structureChanged: boolean;
  projection?: CvLocaleProjection;
  projections?: Record<Locale, CvLocaleProjection>;
  changedBlockCount?: number;
}
export interface PublishedCv {
  updatedAt: string;
  revision: number;
  content: CvDocument;
}

// Entity IDs and list sizes are local to one translation. Only compare its own revisions.
function shape(cv: CvLocaleProjection): string {
  const ids = (items: Array<{ id: string }>) => items.map((item) => item.id);
  return JSON.stringify({
    headerLines: cv.headerLines.length,
    contacts: ids(cv.contacts),
    about: cv.about.length,
    experience: cv.experience.map((x) => [
      x.id,
      ids(x.roles),
      x.roles.map((r) => r.achievements.length),
      x.technologies.length,
    ]),
    projects: cv.projects.map((x) => [x.id, x.technologies.length, x.links.length]),
    education: ids(cv.education),
    certifications: ids(cv.certifications),
    languages: ids(cv.languages),
    topSkills: cv.topSkills.length,
    skillGroups: cv.skillGroups.map((x) => [x.id, x.skills.length]),
  });
}
function localized(cv: CvLocaleProjection): LocalizedCv {
  const { locale: _locale, schemaVersion: _version, ...content } = cv;
  return content;
}
function merge(projections: Record<Locale, CvLocaleProjection>): CvDocument {
  return {
    schemaVersion: 2,
    locales: {
      en: localized(projections.en),
      ru: localized(projections.ru),
      es: localized(projections.es),
    },
  };
}
function seedDirectory(): string {
  if (process.env.CV_SEED_DIR) {
    return resolve(process.env.CV_SEED_DIR);
  }
  const candidates = [
    resolve(process.cwd(), 'cv'),
    resolve(process.cwd(), '../cv'),
    resolve(process.cwd(), '../../cv'),
  ];
  const found = candidates.find((candidate) => existsSync(resolve(candidate, 'V4_EN.md')));
  if (!found) {
    throw new Error(
      'CV seed files are missing. Set CV_SEED_DIR to the directory containing V4_EN.md, V4_RU.md, and V4_ES.md.',
    );
  }
  return found;
}
function readSeeds(): {
  projections: Record<Locale, CvLocaleProjection>;
  sources: Record<Locale, string>;
} {
  const directory = seedDirectory();
  const sources = Object.fromEntries(
    locales.map((locale) => [
      locale,
      readFileSync(resolve(directory, `V4_${locale.toUpperCase()}.md`), 'utf8'),
    ]),
  ) as Record<Locale, string>;
  const projections = Object.fromEntries(
    locales.map((locale) => [locale, parseLocaleMarkdown(locale, sources[locale])]),
  ) as Record<Locale, CvLocaleProjection>;
  return { projections, sources };
}
function readPublishedCv(): PublishedCv | undefined {
  const row = getDb()
    .prepare(
      "SELECT schema_version, content_json, updated_at, revision FROM cv_documents WHERE id = 'main'",
    )
    .get() as
    | { schema_version: number; content_json: string; updated_at: string; revision: number }
    | undefined;
  if (!row) {
    return;
  }
  if (row.schema_version !== 2) {
    throw new Error('Unsupported CV schema in cv_documents. An explicit migration is required.');
  }
  return {
    updatedAt: row.updated_at,
    revision: row.revision,
    content: parseStoredDocument(row.content_json),
  };
}

function ensureSeeded(): PublishedCv {
  initDatabase();
  const existing = readPublishedCv();
  if (existing) {
    return existing;
  }
  const db = getDb();
  return db
    .transaction(() => {
      const current = readPublishedCv();
      if (current) {
        return current;
      }
      if (
        db
          .prepare(
            "SELECT 1 FROM cv_sources UNION ALL SELECT 1 FROM content_revisions WHERE entity_type = 'cv' AND entity_id = 'main' LIMIT 1",
          )
          .get()
      ) {
        throw new Error(
          'CV document is missing but sources or revisions exist. Recover the database before seeding.',
        );
      }
      const { projections, sources } = readSeeds();
      const content = merge(projections);
      const now = new Date().toISOString();
      db.prepare(
        "INSERT INTO cv_documents(id, schema_version, content_json, updated_at, revision) VALUES('main', 2, ?, ?, 1)",
      ).run(JSON.stringify(content), now);
      const put = db.prepare(
        'INSERT INTO cv_sources(locale, source_markdown, updated_at, revision) VALUES(?, ?, ?, 1)',
      );
      for (const locale of locales) {
        put.run(locale, sources[locale], now);
      }
      return { updatedAt: now, revision: 1, content };
    })
    .immediate();
}
export function getCvDocument(): PublishedCv {
  return ensureSeeded();
}
export function getPublishedCv(locale: Locale): CvLocaleProjection {
  if (!isLocale(locale)) {
    throw new Error('Unsupported CV locale.');
  }
  return project(ensureSeeded().content, locale);
}
function compare(next: CvLocaleProjection, previous: CvLocaleProjection): ImportPreview {
  const structureChanged = shape(next) !== shape(previous);
  const keys = Object.keys({ ...previous, ...next }) as Array<keyof CvLocaleProjection>;
  const changedBlockCount = keys.filter(
    (key) => JSON.stringify(next[key]) !== JSON.stringify(previous[key]),
  ).length;
  return { ok: true, errors: [], structureChanged, projection: next, changedBlockCount };
}
export function previewCvImport(locale: Locale, markdown: string): ImportPreview {
  try {
    if (!isLocale(locale)) {
      throw new Error('Unsupported CV locale.');
    }
    const projection = parseLocaleMarkdown(locale, markdown);
    return compare(projection, project(ensureSeeded().content, locale));
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : 'Could not parse CV Markdown.'],
      structureChanged: false,
    };
  }
}
export function previewCvEditorProjection(
  locale: Locale,
  projection: CvLocaleProjection,
): ImportPreview {
  try {
    if (!isLocale(locale) || projection.locale !== locale) {
      throw new Error('Unsupported CV locale.');
    }
    validateProjection(projection);
    return compare(projection, project(ensureSeeded().content, locale));
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : 'Could not validate these CV changes.'],
      structureChanged: false,
    };
  }
}
function readSources(): Partial<Record<Locale, string>> {
  const rows = getDb()
    .prepare('SELECT locale, source_markdown FROM cv_sources ORDER BY locale')
    .all() as Array<{ locale: Locale; source_markdown: string }>;
  return Object.fromEntries(rows.map((row) => [row.locale, row.source_markdown]));
}

function recordRevision(actorEmail: string, timestamp: string): void {
  const sources = readSources();
  if (!locales.every((locale) => sources[locale]?.trim())) {
    throw new Error('Cannot save a revision without all three current CV sources.');
  }
  getDb()
    .prepare(
      `INSERT INTO content_revisions(id, entity_type, entity_id, content_json, source_markdown, created_at, actor_email)
    SELECT ?, 'cv', id, content_json, ?, ?, ? FROM cv_documents WHERE id = 'main'`,
    )
    .run(randomUUID(), JSON.stringify(sources), timestamp, actorEmail);
}
function saveProjections(
  projections: Record<Locale, CvLocaleProjection>,
  sources: Partial<Record<Locale, string>>,
  actorEmail: string,
): PublishedCv {
  return saveDocument(merge(projections), sources, actorEmail);
}
export function restoreCvSnapshot(
  contentJson: string,
  sources: Record<Locale, string>,
  actorEmail: string,
): PublishedCv {
  const content = parseStoredDocument(contentJson);
  return saveDocument(content, sources, actorEmail, contentJson);
}
function saveDocument(
  content: CvDocument,
  sources: Partial<Record<Locale, string>>,
  actorEmail: string,
  contentJson = JSON.stringify(content),
): PublishedCv {
  const db = getDb();
  const save = db.transaction(() => {
    ensureSeeded();
    const timestamp = new Date().toISOString();
    recordRevision(actorEmail, timestamp);
    db.prepare(
      "UPDATE cv_documents SET schema_version = 2, content_json = ?, updated_at = ?, revision = revision + 1 WHERE id = 'main'",
    ).run(contentJson, timestamp);
    const put = db.prepare(
      `INSERT INTO cv_sources(locale, source_markdown, updated_at, revision) VALUES (?, ?, ?, 1) ON CONFLICT(locale) DO UPDATE SET source_markdown = excluded.source_markdown, updated_at = excluded.updated_at, revision = cv_sources.revision + 1`,
    );
    for (const locale of locales) {
      if (sources[locale] !== undefined) {
        put.run(locale, sources[locale], timestamp);
      }
    }
    const row = db.prepare("SELECT revision FROM cv_documents WHERE id = 'main'").get() as {
      revision: number;
    };
    return { updatedAt: timestamp, revision: row.revision, content };
  });
  return save.immediate();
}
export function publishCvImport(locale: Locale, markdown: string, actorEmail: string): PublishedCv {
  const preview = previewCvImport(locale, markdown);
  if (!preview.ok || !preview.projection) {
    throw new Error(preview.errors.join(' '));
  }
  const current = ensureSeeded().content;
  const projections = {
    en: project(current, 'en'),
    ru: project(current, 'ru'),
    es: project(current, 'es'),
  };
  projections[locale] = preview.projection;
  return saveProjections(projections, { [locale]: markdown }, actorEmail);
}
export function publishCvEditorProjection(
  locale: Locale,
  projection: CvLocaleProjection,
  sourceMarkdown: string,
  actorEmail: string,
): PublishedCv {
  const preview = previewCvEditorProjection(locale, projection);
  if (!preview.ok || !preview.projection) {
    throw new Error(preview.errors.join(' '));
  }
  const current = ensureSeeded().content;
  const projections = {
    en: project(current, 'en'),
    ru: project(current, 'ru'),
    es: project(current, 'es'),
  };
  projections[locale] = projection;
  return saveProjections(projections, { [locale]: sourceMarkdown }, actorEmail);
}
export function previewCvBatchImport(sources: Partial<Record<Locale, string>>): ImportPreview {
  try {
    if (!locales.every((locale) => typeof sources[locale] === 'string')) {
      throw new Error('Upload EN, RU and ES Markdown files together.');
    }
    const projections = Object.fromEntries(
      locales.map((locale) => [locale, parseLocaleMarkdown(locale, sources[locale] as string)]),
    ) as Record<Locale, CvLocaleProjection>;
    const current = ensureSeeded().content;
    const comparisons = locales.map((locale) =>
      compare(projections[locale], project(current, locale)),
    );
    return {
      ok: true,
      errors: [],
      structureChanged: comparisons.some((result) => result.structureChanged),
      projection: projections.en,
      projections,
      changedBlockCount: comparisons.reduce(
        (sum, result) => sum + (result.changedBlockCount ?? 0),
        0,
      ),
    };
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : 'Could not parse CV Markdown.'],
      structureChanged: false,
    };
  }
}
export function publishCvBatchImport(
  sources: Record<Locale, string>,
  actorEmail: string,
): PublishedCv {
  const preview = previewCvBatchImport(sources);
  if (!preview.ok || !preview.projections) {
    throw new Error(preview.errors.join(' '));
  }
  return saveProjections(preview.projections, sources, actorEmail);
}

function repairedDocument(
  content: CvDocument,
  sources: Partial<Record<Locale, string>>,
): CvDocument | undefined {
  let changed = false;
  for (const locale of locales) {
    const source = sources[locale];
    if (!source) {
      return;
    }
    const { corrected, legacy } = parseExperienceForMigration(source);
    const current = content.locales[locale].experience;
    if (current.length !== corrected.length || current.length !== legacy.length) {
      return;
    }
    // The first repair could fix single-role companies while leaving the
    // extra achievements on the last role of multi-role companies.
    for (const [index, company] of current.entries()) {
      if (isDeepStrictEqual(company, corrected[index])) {
        continue;
      }
      if (!isDeepStrictEqual(company, legacy[index])) {
        return;
      }
      changed = true;
    }
    content.locales[locale].experience = corrected;
    validateProjection(project(content, locale));
  }
  return changed ? content : undefined;
}

export function migrateCvAchievements(): void {
  initDatabase();
  const db = getDb();
  db.transaction(() => {
    // The marker commits together with the repair, including a deliberate no-op.
    const marker = db
      .prepare(
        'INSERT INTO data_migrations(id, completed_at) VALUES (?, ?) ON CONFLICT(id) DO NOTHING',
      )
      .run('cv-achievements-v2', new Date().toISOString());
    if (!marker.changes) {
      return;
    }
    const current = readPublishedCv();
    if (!current) {
      return;
    }
    const sources = readSources();
    let repaired: CvDocument | undefined;
    try {
      repaired = repairedDocument(current.content, sources);
    } catch {
      // Invalid Markdown or a failed projection check makes the repair unsafe.
      return;
    }
    if (repaired) {
      saveDocument(repaired, {}, 'cv-importer-repair');
    }
  }).immediate();
}

export function replacePublishedCvLocale(
  locale: Locale,
  projection: CvLocaleProjection,
  sourceMarkdown: string,
  actorEmail: string,
): PublishedCv {
  return publishCvEditorProjection(locale, projection, sourceMarkdown, actorEmail);
}
