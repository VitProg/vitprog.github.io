import { readAssetFile, writeAssetFile } from './asset-files';
import { randomUUID } from 'node:crypto';
import { getDb, initDatabase } from './db';
import type { Locale, PortfolioPage, PortfolioPageSummary } from '../../app/types/content';
import { locales } from './content-locales';
import { isSafePortfolioSlug, parsePortfolioPage } from './portfolio-validation';

export type {
  PortfolioBlock,
  PortfolioLocaleContent,
  PortfolioPage,
  PortfolioPageSummary,
} from '../../app/types/content';
export { isLocale as isPortfolioLocale } from './content-locales';
export { isSafePortfolioSlug, parsePortfolioPage } from './portfolio-validation';

export interface PortfolioRouteEntry {
  kind: 'index' | 'page';
  slug: string | null;
  locale: Locale;
  path: string;
}

export interface PortfolioAsset {
  id: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  originalName: string;
  width: number;
  height: number;
  byteSize: number;
  checksum: string;
}

const MAX_PAGE_ASSET_BYTES = 40 * 1024 * 1024;
let portfolioTablesReady = false;

function ensurePortfolioTables(): void {
  if (portfolioTablesReady) {
    return;
  }
  initDatabase();
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS portfolio_pages (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      page_json TEXT NOT NULL CHECK (json_valid(page_json)),
      published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
      sort_order INTEGER NOT NULL DEFAULT 100,
      updated_at TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1
    );
    CREATE INDEX IF NOT EXISTS portfolio_pages_public_order_idx
      ON portfolio_pages(published, sort_order, slug);
    CREATE TABLE IF NOT EXISTS portfolio_assets (
      id TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
      original_name TEXT NOT NULL,
      width INTEGER NOT NULL CHECK (width > 0),
      height INTEGER NOT NULL CHECK (height > 0),
      byte_size INTEGER NOT NULL CHECK (byte_size > 0),
      checksum TEXT NOT NULL,
      file_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      actor_email TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS portfolio_asset_refs (
      asset_id TEXT NOT NULL REFERENCES portfolio_assets(id) ON DELETE CASCADE,
      page_id TEXT NOT NULL REFERENCES portfolio_pages(id) ON DELETE CASCADE,
      PRIMARY KEY (asset_id, page_id)
    );
    CREATE INDEX IF NOT EXISTS portfolio_asset_refs_page_idx ON portfolio_asset_refs(page_id);
    CREATE TABLE IF NOT EXISTS portfolio_revisions (
      id TEXT PRIMARY KEY,
      page_id TEXT NOT NULL,
      page_json TEXT NOT NULL CHECK (json_valid(page_json)),
      created_at TEXT NOT NULL,
      actor_email TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS portfolio_revisions_page_idx ON portfolio_revisions(page_id, created_at DESC);
  `);
  const db = getDb();
  const columns = db.prepare('PRAGMA table_info(portfolio_assets)').all() as Array<{
    name: string;
  }>;
  if (!columns.some((column) => column.name === 'file_name')) {
    db.exec("ALTER TABLE portfolio_assets ADD COLUMN file_name TEXT NOT NULL DEFAULT ''");
  }
  if (columns.some((column) => column.name === 'bytes')) {
    const rows = db.prepare('SELECT id FROM portfolio_assets').all() as Array<{ id: string }>;
    for (const { id } of rows) {
      const row = db.prepare('SELECT bytes,checksum FROM portfolio_assets WHERE id=?').get(id) as {
        bytes: Buffer;
        checksum: string;
      };
      if (row.bytes.length) {
        writeAssetFile(id, row.bytes, row.checksum);
      }
      readAssetFile(id, row.checksum);
    }
    db.transaction(() => {
      db.exec("UPDATE portfolio_assets SET file_name=id WHERE file_name=''");
      db.exec('ALTER TABLE portfolio_assets DROP COLUMN bytes');
    }).immediate();
  }
  portfolioTablesReady = true;
}

function collectAssetIds(page: PortfolioPage): string[] {
  const ids = new Set<string>();
  for (const locale of locales) {
    for (const block of page.locales[locale]?.blocks ?? []) {
      if (block.type === 'hero' && block.assetId) {
        ids.add(block.assetId);
      }
      if (block.type === 'gallery') {
        for (const image of block.images) {
          ids.add(image.assetId);
        }
      }
    }
  }
  return [...ids];
}

function getStoredPage(row: { page_json: string }): PortfolioPage {
  return parsePortfolioPage(JSON.parse(row.page_json));
}

function getPageByColumn(column: 'id' | 'slug', value: string): PortfolioPage | null {
  ensurePortfolioTables();
  const row = getDb()
    .prepare(`SELECT page_json FROM portfolio_pages WHERE ${column} = ?`)
    .get(value) as { page_json: string } | undefined;
  return row ? getStoredPage(row) : null;
}

export function createPortfolioDraft(slugValue: string): PortfolioPage {
  ensurePortfolioTables();
  const slug = slugValue.trim().toLowerCase();
  if (!isSafePortfolioSlug(slug)) {
    throw new Error('Slug must use lowercase letters, numbers, and hyphens.');
  }
  if (getPageByColumn('slug', slug)) {
    throw new Error('A portfolio page with this slug already exists.');
  }
  const id = randomUUID();
  const page: PortfolioPage = {
    schemaVersion: 1,
    id,
    slug,
    canonicalSlug: slug,
    locales: { en: null, ru: null, es: null },
    published: false,
    sortOrder: 100,
  };
  const now = new Date().toISOString();
  getDb()
    .prepare(
      'INSERT INTO portfolio_pages (id, slug, page_json, published, sort_order, updated_at, revision) VALUES (?, ?, ?, 0, ?, ?, 1)',
    )
    .run(id, slug, JSON.stringify(page), page.sortOrder, now);
  return page;
}

export function getPortfolioPageById(id: string): PortfolioPage | null {
  return getPageByColumn('id', id);
}

export function getPortfolioPage(
  slug: string,
  locale: Locale,
  includeUnpublished = false,
): PortfolioPage | null {
  const page = getPageByColumn('slug', slug);
  if (!page || (!includeUnpublished && !page.published) || !page.locales[locale]) {
    return null;
  }
  return page;
}

export function listPortfolioPages(
  locale: Locale,
  includeUnpublished = false,
): PortfolioPageSummary[] {
  ensurePortfolioTables();
  const rows = getDb()
    .prepare(
      `SELECT id, slug, page_json AS pageJson, updated_at AS updatedAt, revision
    FROM portfolio_pages ${includeUnpublished ? '' : 'WHERE published = 1'} ORDER BY sort_order, slug`,
    )
    .all() as Array<{
    id: string;
    slug: string;
    pageJson: string;
    updatedAt: string;
    revision: number;
  }>;
  return rows.flatMap((row) => {
    const page = getStoredPage({ page_json: row.pageJson });
    const content = page.locales[locale];
    if (!content || (!includeUnpublished && !page.published)) {
      return [];
    }
    return [
      {
        id: row.id,
        slug: row.slug,
        title: content.title,
        description: content.description,
        role: content.role,
        sortOrder: page.sortOrder,
        updatedAt: row.updatedAt,
        revision: row.revision,
        published: page.published,
        locales: locales.filter((code) => page.locales[code] !== null),
      },
    ];
  });
}

export function listAdminPortfolioPages(): PortfolioPageSummary[] {
  ensurePortfolioTables();
  const rows = getDb()
    .prepare(
      'SELECT id, slug, page_json AS pageJson, updated_at AS updatedAt, revision FROM portfolio_pages ORDER BY sort_order, slug',
    )
    .all() as Array<{
    id: string;
    slug: string;
    pageJson: string;
    updatedAt: string;
    revision: number;
  }>;
  return rows.map((row) => {
    const page = getStoredPage({ page_json: row.pageJson });
    const locale = locales.find((code) => page.locales[code] !== null);
    const content = locale ? page.locales[locale] : null;
    return {
      id: row.id,
      slug: row.slug,
      title: content?.title ?? 'Untitled draft',
      description: content?.description ?? 'No locale content yet.',
      role: content?.role ?? '',
      sortOrder: page.sortOrder,
      updatedAt: row.updatedAt,
      revision: row.revision,
      published: page.published,
      locales: locales.filter((code) => page.locales[code] !== null),
    };
  });
}

export interface PortfolioRevisionSummary {
  id: string;
  createdAt: string;
  actorEmail: string;
}

export function listPortfolioRevisions(pageId: string): PortfolioRevisionSummary[] {
  ensurePortfolioTables();
  return getDb()
    .prepare(
      'SELECT id, created_at AS createdAt, actor_email AS actorEmail FROM portfolio_revisions WHERE page_id = ? ORDER BY created_at DESC LIMIT 50',
    )
    .all(pageId) as PortfolioRevisionSummary[];
}

export function restorePortfolioRevision(
  pageId: string,
  revisionId: string,
  actorEmail: string,
): PortfolioPage {
  ensurePortfolioTables();
  const row = getDb()
    .prepare('SELECT page_json FROM portfolio_revisions WHERE id = ? AND page_id = ?')
    .get(revisionId, pageId) as { page_json: string } | undefined;
  if (!row) {
    throw new Error('Portfolio revision was not found.');
  }
  return savePortfolioPage(getStoredPage(row), actorEmail);
}

export function listPublishedPortfolioRoutes(): PortfolioRouteEntry[] {
  ensurePortfolioTables();
  const rows = getDb()
    .prepare('SELECT page_json FROM portfolio_pages WHERE published = 1 ORDER BY sort_order, slug')
    .all() as Array<{ page_json: string }>;
  const pages = rows.map((row) => getStoredPage(row));
  const routes: PortfolioRouteEntry[] = [];
  for (const locale of locales) {
    const localized = pages.filter((page) => page.locales[locale] !== null);
    if (localized.length) {
      routes.push({
        kind: 'index',
        slug: null,
        locale,
        path: locale === 'en' ? '/portfolio/' : `/${locale}/portfolio/`,
      });
    }
    for (const page of localized) {
      routes.push({
        kind: 'page',
        slug: page.slug,
        locale,
        path: `${locale === 'en' ? '' : `/${locale}`}/portfolio/${page.slug}/`,
      });
    }
  }
  return routes;
}

function recordRevision(page: PortfolioPage, actorEmail: string): void {
  getDb()
    .prepare(
      'INSERT INTO portfolio_revisions (id, page_id, page_json, created_at, actor_email) VALUES (?, ?, ?, ?, ?)',
    )
    .run(randomUUID(), page.id, JSON.stringify(page), new Date().toISOString(), actorEmail);
}

export function savePortfolioPage(pageValue: unknown, actorEmail: string): PortfolioPage {
  ensurePortfolioTables();
  const page = parsePortfolioPage(pageValue);
  const db = getDb();
  const save = db.transaction(() => {
    const existing = getPageByColumn('id', page.id);
    if (existing && existing.slug !== page.slug) {
      throw new Error('A published portfolio slug is stable and cannot be changed.');
    }
    if (!existing && getPageByColumn('slug', page.slug)) {
      throw new Error('A portfolio page with this slug already exists.');
    }
    const ids = collectAssetIds(page);
    if (ids.length) {
      const placeholders = ids.map(() => '?').join(',');
      const rows = db
        .prepare(
          `SELECT id, byte_size AS byteSize FROM portfolio_assets WHERE id IN (${placeholders})`,
        )
        .all(...ids) as Array<{ id: string; byteSize: number }>;
      if (rows.length !== ids.length) {
        throw new Error('One or more referenced images do not exist.');
      }
      if (
        page.published &&
        rows.reduce((total, row) => total + row.byteSize, 0) > MAX_PAGE_ASSET_BYTES
      ) {
        throw new Error('Published page images exceed the 40 MiB total limit.');
      }
    }
    if (existing) {
      recordRevision(existing, actorEmail);
    } else {
      recordRevision(page, actorEmail);
    }
    const timestamp = new Date().toISOString();
    db.prepare(
      `INSERT INTO portfolio_pages (id, slug, page_json, published, sort_order, updated_at, revision)
      VALUES (?, ?, ?, ?, ?, ?, 1)
      ON CONFLICT(id) DO UPDATE SET page_json = excluded.page_json, published = excluded.published,
        sort_order = excluded.sort_order, updated_at = excluded.updated_at, revision = portfolio_pages.revision + 1`,
    ).run(
      page.id,
      page.slug,
      JSON.stringify(page),
      page.published ? 1 : 0,
      page.sortOrder,
      timestamp,
    );
    db.prepare('DELETE FROM portfolio_asset_refs WHERE page_id = ?').run(page.id);
    const insertRef = db.prepare(
      'INSERT INTO portfolio_asset_refs (asset_id, page_id) VALUES (?, ?)',
    );
    for (const id of ids) {
      insertRef.run(id, page.id);
    }
    return page;
  });
  return save.immediate();
}

export function deletePortfolioPage(id: string, actorEmail: string): boolean {
  ensurePortfolioTables();
  const page = getPageByColumn('id', id);
  if (!page) {
    return false;
  }
  const db = getDb();
  const remove = db.transaction(() => {
    recordRevision(page, actorEmail);
    db.prepare('DELETE FROM portfolio_pages WHERE id = ?').run(id);
  });
  remove.immediate();
  return true;
}

export function storePortfolioAsset(
  asset: Omit<PortfolioAsset, 'bytes'> & { bytes: Buffer },
  actorEmail: string,
): void {
  ensurePortfolioTables();
  writeAssetFile(asset.id, asset.bytes, asset.checksum);
  getDb()
    .prepare(
      `INSERT INTO portfolio_assets (id, mime_type, original_name, width, height, byte_size, checksum, file_name, created_at, actor_email)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      asset.id,
      asset.mimeType,
      asset.originalName,
      asset.width,
      asset.height,
      asset.byteSize,
      asset.checksum,
      asset.id,
      new Date().toISOString(),
      actorEmail,
    );
}

export function getPortfolioAsset(id: string, preview = false): PortfolioAsset | null {
  ensurePortfolioTables();
  const row = getDb()
    .prepare(
      `SELECT a.id, a.mime_type AS mimeType, a.original_name AS originalName,
      a.width, a.height, a.byte_size AS byteSize, a.checksum
    FROM portfolio_assets a
    WHERE a.id = ? AND (${preview ? '1 = 1' : `EXISTS (SELECT 1 FROM portfolio_asset_refs r JOIN portfolio_pages p ON p.id = r.page_id WHERE r.asset_id = a.id AND p.published = 1)`})`,
    )
    .get(id) as
    | {
        id: string;
        mimeType: PortfolioAsset['mimeType'];
        originalName: string;
        width: number;
        height: number;
        byteSize: number;
        checksum: string;
      }
    | undefined;
  return row ?? null;
}

export function portfolioAssetMetadata(id: string): Omit<PortfolioAsset, 'bytes'> | null {
  ensurePortfolioTables();
  const row = getDb()
    .prepare(
      `SELECT id, mime_type AS mimeType, original_name AS originalName,
      width, height, byte_size AS byteSize, checksum
    FROM portfolio_assets WHERE id = ?`,
    )
    .get(id) as Omit<PortfolioAsset, 'bytes'> | undefined;
  return row ?? null;
}

export function initializePortfolioMedia(): void {
  ensurePortfolioTables();
}
