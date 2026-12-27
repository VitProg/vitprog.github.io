import { randomUUID } from 'node:crypto';
import { getDb, initDatabase } from './db';
import type { Locale } from './cv';

export type PortfolioBlock =
  | {
      id: string;
      type: 'hero';
      title: string;
      summary: string;
      role?: string;
      assetId?: string;
      alt?: string;
    }
  | { id: string; type: 'richText'; heading?: string; text: string }
  | {
      id: string;
      type: 'gallery';
      heading?: string;
      images: Array<{ assetId: string; alt: string; caption?: string }>;
    }
  | {
      id: string;
      type: 'featureList';
      heading?: string;
      items: Array<{ title: string; description?: string }>;
    }
  | {
      id: string;
      type: 'steps';
      heading?: string;
      items: Array<{ title: string; description?: string }>;
    }
  | { id: string; type: 'quote'; text: string; attribution?: string }
  | {
      id: string;
      type: 'metrics';
      heading?: string;
      items: Array<{ value: string; label: string; detail?: string }>;
    }
  | {
      id: string;
      type: 'callToAction';
      heading: string;
      text: string;
      linkLabel: string;
      url: string;
    };

export interface PortfolioLocaleContent {
  title: string;
  description: string;
  role: string;
  blocks: PortfolioBlock[];
}

export interface PortfolioPage {
  schemaVersion: 1;
  id: string;
  slug: string;
  locales: Record<Locale, PortfolioLocaleContent | null>;
  published: boolean;
  sortOrder: number;
  canonicalSlug: string;
}

export interface PortfolioPageSummary {
  id: string;
  slug: string;
  title: string;
  description: string;
  role: string;
  sortOrder: number;
  updatedAt: string;
  revision: number;
  published: boolean;
  locales: Locale[];
}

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
  bytes: Buffer;
}

const locales: Locale[] = ['en', 'ru', 'es'];
const supportedBlockTypes = new Set([
  'hero',
  'richText',
  'gallery',
  'featureList',
  'steps',
  'quote',
  'metrics',
  'callToAction',
]);
const MAX_PAGE_JSON_BYTES = 1024 * 1024;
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
      bytes BLOB NOT NULL,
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
  portfolioTablesReady = true;
}

export function isSafePortfolioSlug(value: string): boolean {
  return value.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, name: string, maximum = 20_000): string {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.length > maximum ||
    /<\/?[a-z][^>]*>/i.test(value)
  ) {
    throw new Error(`${name} must be non-empty plain text within its size limit.`);
  }
  if (/http:\/\//i.test(value)) {
    throw new Error(`${name} may only contain HTTPS external links.`);
  }
  return value.trim();
}

function optionalText(value: unknown, name: string, maximum = 20_000): string | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  return text(value, name, maximum);
}

function assetId(value: unknown, name: string): string {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  ) {
    throw new Error(`${name} must be a valid asset ID.`);
  }
  return value;
}

function safeActionUrl(value: unknown): string {
  const url = text(value, 'Call-to-action URL', 2048);
  if (url.startsWith('/') && !url.startsWith('//') && !url.includes('\\')) {
    return url;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
      return parsed.href;
    }
  } catch {
    /* report the same validation message below */
  }
  throw new Error('Call-to-action links must use HTTPS or a safe local path.');
}

function parseItems(
  value: unknown,
  name: string,
  kind: 'metric',
): Array<{ value: string; label: string; detail?: string }>;
function parseItems(
  value: unknown,
  name: string,
  kind: 'feature' | 'step',
): Array<{ title: string; description?: string }>;
function parseItems(value: unknown, name: string, kind: 'feature' | 'step' | 'metric') {
  if (!Array.isArray(value) || value.length < 1 || value.length > 40) {
    throw new Error(`${name} needs between 1 and 40 items.`);
  }
  return value.map((item, index) => {
    if (!record(item)) {
      throw new Error(`${name} item ${index + 1} is invalid.`);
    }
    if (kind === 'metric') {
      return {
        value: text(item.value, `${name} value`, 100),
        label: text(item.label, `${name} label`, 300),
        detail: optionalText(item.detail, `${name} detail`, 1000),
      };
    }
    return {
      title: text(item.title, `${name} title`, 300),
      description: optionalText(item.description, `${name} description`, 3000),
    };
  });
}

function parseBlock(value: unknown): PortfolioBlock {
  if (!record(value) || !supportedBlockTypes.has(String(value.type))) {
    throw new Error('A portfolio block has an unsupported type.');
  }
  const id = typeof value.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value.id) ? value.id : '';
  if (!id) {
    throw new Error('Each portfolio block needs a stable alphanumeric id.');
  }
  const heading = optionalText(value.heading, 'Block heading', 300);
  switch (value.type) {
    case 'hero': {
      const imageId =
        value.assetId === undefined ? undefined : assetId(value.assetId, 'Hero image ID');
      const alt = optionalText(value.alt, 'Hero image alt text', 300);
      if (imageId && !alt) {
        throw new Error('A hero image needs meaningful alt text.');
      }
      return {
        id,
        type: 'hero',
        title: text(value.title, 'Hero title', 300),
        summary: text(value.summary, 'Hero summary'),
        role: optionalText(value.role, 'Hero role', 300),
        assetId: imageId,
        alt,
      };
    }
    case 'richText':
      return { id, type: 'richText', heading, text: text(value.text, 'Rich text') };
    case 'gallery': {
      if (!Array.isArray(value.images) || value.images.length < 1 || value.images.length > 30) {
        throw new Error('A gallery needs between 1 and 30 images.');
      }
      const images = value.images.map((image, index) => {
        if (!record(image)) {
          throw new Error(`Gallery image ${index + 1} is invalid.`);
        }
        return {
          assetId: assetId(image.assetId, 'Gallery asset ID'),
          alt: text(image.alt, 'Gallery alt text', 300),
          caption: optionalText(image.caption, 'Gallery caption', 1000),
        };
      });
      return { id, type: 'gallery', heading, images };
    }
    case 'featureList':
      return {
        id,
        type: 'featureList',
        heading,
        items: parseItems(value.items, 'Feature list', 'feature'),
      };
    case 'steps':
      return { id, type: 'steps', heading, items: parseItems(value.items, 'Steps', 'step') };
    case 'quote':
      return {
        id,
        type: 'quote',
        text: text(value.text, 'Quote', 6000),
        attribution: optionalText(value.attribution, 'Quote attribution', 300),
      };
    case 'metrics':
      return { id, type: 'metrics', heading, items: parseItems(value.items, 'Metrics', 'metric') };
    case 'callToAction':
      return {
        id,
        type: 'callToAction',
        heading: text(value.heading, 'Call-to-action heading', 300),
        text: text(value.text, 'Call-to-action text', 3000),
        linkLabel: text(value.linkLabel, 'Call-to-action link label', 100),
        url: safeActionUrl(value.url),
      };
  }
  throw new Error('A portfolio block has an unsupported type.');
}

function parseLocaleContent(value: unknown, locale: Locale): PortfolioLocaleContent | null {
  if (value === null) {
    return null;
  }
  if (!record(value) || !Array.isArray(value.blocks) || value.blocks.length > 60) {
    throw new Error(`${locale.toUpperCase()} locale content is invalid.`);
  }
  const blocks = value.blocks.map(parseBlock);
  if (new Set(blocks.map((block) => block.id)).size !== blocks.length) {
    throw new Error(`${locale.toUpperCase()} block IDs must be unique.`);
  }
  return {
    title: text(value.title, `${locale.toUpperCase()} title`, 300),
    description: text(value.description, `${locale.toUpperCase()} description`, 1000),
    role: text(value.role, `${locale.toUpperCase()} role`, 300),
    blocks,
  };
}

export function parsePortfolioPage(value: unknown): PortfolioPage {
  if (!record(value) || value.schemaVersion !== 1) {
    throw new Error('Portfolio page JSON must use schemaVersion 1.');
  }
  if (
    typeof value.id !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.id)
  ) {
    throw new Error('Portfolio page ID is invalid.');
  }
  if (typeof value.slug !== 'string' || !isSafePortfolioSlug(value.slug)) {
    throw new Error('Slug must use lowercase letters, numbers, and hyphens.');
  }
  if (!record(value.locales)) {
    throw new Error('Portfolio page locales are required.');
  }
  if (typeof value.published !== 'boolean') {
    throw new Error('Published must be true or false.');
  }
  if (
    !Number.isSafeInteger(value.sortOrder) ||
    Number(value.sortOrder) < 0 ||
    Number(value.sortOrder) > 100_000
  ) {
    throw new Error('Sort order must be a whole number between 0 and 100000.');
  }
  const canonicalSlug = typeof value.canonicalSlug === 'string' ? value.canonicalSlug : value.slug;
  if (canonicalSlug !== value.slug) {
    throw new Error('The canonical slug must match the stable page slug.');
  }
  const localeValues = value.locales;
  const parsedLocales = Object.fromEntries(
    locales.map((locale) => [locale, parseLocaleContent(localeValues[locale], locale)]),
  ) as Record<Locale, PortfolioLocaleContent | null>;
  const structures = locales
    .map((locale) =>
      parsedLocales[locale]?.blocks.map((block) => `${block.id}:${block.type}`).join('|'),
    )
    .filter((shape): shape is string => shape !== undefined);
  if (new Set(structures).size > 1) {
    throw new Error('Translated locales must keep the same block IDs, types, and order.');
  }
  if (value.published && !locales.some((locale) => parsedLocales[locale] !== null)) {
    throw new Error('Publish at least one locale before making this page public.');
  }
  const json = JSON.stringify(value);
  if (Buffer.byteLength(json, 'utf8') > MAX_PAGE_JSON_BYTES) {
    throw new Error('Portfolio page JSON exceeds the 1 MiB limit.');
  }
  return {
    schemaVersion: 1,
    id: value.id,
    slug: value.slug,
    locales: parsedLocales,
    published: value.published,
    sortOrder: Number(value.sortOrder),
    canonicalSlug,
  };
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
  getDb()
    .prepare(
      `INSERT INTO portfolio_assets (id, mime_type, original_name, width, height, byte_size, checksum, bytes, created_at, actor_email)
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
      asset.bytes,
      new Date().toISOString(),
      actorEmail,
    );
}

export function getPortfolioAsset(id: string, preview = false): PortfolioAsset | null {
  ensurePortfolioTables();
  const row = getDb()
    .prepare(
      `SELECT a.id, a.mime_type AS mimeType, a.original_name AS originalName,
      a.width, a.height, a.byte_size AS byteSize, a.checksum, a.bytes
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
        bytes: Buffer;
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

export function isPortfolioLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'ru' || value === 'es';
}
