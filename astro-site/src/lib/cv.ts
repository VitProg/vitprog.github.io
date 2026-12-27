import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { getDb, initDatabase } from './db';

export type Locale = 'en' | 'ru' | 'es';

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'ru' || value === 'es';
}

export type CvBlock =
  | { id: string; type: 'paragraph'; text: string }
  | { id: string; type: 'list'; items: string[] }
  | { id: string; type: 'subheading'; level: 3 | 4; text: string };

export interface CvSection {
  id: string;
  title: string;
  blocks: CvBlock[];
}

export interface CvLocaleProjection {
  locale: Locale;
  name: string;
  role: string;
  headline?: string;
  headerLines: string[];
  sections: CvSection[];
}

interface Localized<T> {
  en: T;
  ru: T;
  es: T;
}

type LocalizedCvBlock =
  | { id: string; type: 'paragraph'; text: Localized<string> }
  | { id: string; type: 'list'; items: Localized<string[]> }
  | { id: string; type: 'subheading'; level: 3 | 4; text: Localized<string> };

interface CvDocument {
  schemaVersion: 1;
  profile: {
    name: Localized<string>;
    role: Localized<string>;
    headline: Localized<string | null>;
    headerLines: Localized<string[]>;
  };
  sections: Array<{
    id: string;
    title: Localized<string>;
    blocks: LocalizedCvBlock[];
  }>;
}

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

const localeOrder: Locale[] = ['en', 'ru', 'es'];

const sectionAliases: Record<string, string> = {
  contact: 'contact',
  контакты: 'contact',
  contacto: 'contact',
  about: 'about',
  'о себе': 'about',
  'sobre mí': 'about',
  experience: 'experience',
  опыт: 'experience',
  'experiencia profesional': 'experience',
  'selected projects': 'projects',
  'избранные проекты': 'projects',
  'proyectos destacados': 'projects',
  education: 'education',
  образование: 'education',
  'formación académica': 'education',
  'licenses & certifications': 'certifications',
  'обучение и сертификаты': 'certifications',
  'formación y certificaciones': 'certifications',
  languages: 'languages',
  языки: 'languages',
  idiomas: 'languages',
  skills: 'skills',
  навыки: 'skills',
  компетенции: 'skills',
  competencias: 'skills',
};

function normalizedHeading(value: string): string {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function sectionId(title: string, index: number): string {
  return sectionAliases[normalizedHeading(title)] ?? `section-${index + 1}`;
}

function cleanInlineMarkdown(value: string): string {
  const escaped: string[] = [];
  const protectedValue = value.replace(/\\([\\`*_{}\[\]()#+.!-])/g, (_match, character: string) => {
    const index = escaped.push(character) - 1;
    return `\u0000${index}\u0000`;
  });
  return protectedValue
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 ($2)')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '$1')
    .replace(/(?<!_)_([^_]+)_(?!_)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\u0000(\d+)\u0000/g, (_match, index: string) => escaped[Number(index)] ?? '')
    .trim();
}

function rejectRawHtml(source: string): void {
  if (/<\/?[a-z][^>]*>/i.test(source)) {
    throw new Error('Raw HTML is not accepted. Use Markdown text and links.');
  }
}

function parseLocaleMarkdown(locale: Locale, source: string): CvLocaleProjection {
  if (Buffer.byteLength(source, 'utf8') > 1024 * 1024) {
    throw new Error('CV Markdown exceeds the 1 MiB upload limit.');
  }
  rejectRawHtml(source);

  const lines = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const titleIndex = lines.findIndex((line) => /^#\s+/.test(line));
  if (titleIndex < 0) throw new Error('CV must start with a level-one heading.');

  const name = cleanInlineMarkdown(lines[titleIndex].replace(/^#\s+/, '').replace(/\s+[—–-]\s+CV$/i, ''));
  const firstSectionIndex = lines.findIndex((line, index) => index > titleIndex && /^##\s+/.test(line));
  const headerEnd = firstSectionIndex < 0 ? lines.length : firstSectionIndex;
  const headerLines: string[] = [];
  let role = '';
  let headline: string | undefined;

  for (const rawLine of lines.slice(titleIndex + 1, headerEnd)) {
    const line = rawLine.trim();
    if (!line) continue;

    const inline = cleanInlineMarkdown(line);
    const roleMatch = line.match(/^\*\*(.+?)\*\*$/);
    const headlineMatch = inline.match(/^(?:LinkedIn Headline|Заголовок LinkedIn|Titular de LinkedIn):\s*(.+)$/i);

    if (roleMatch && !role) {
      role = cleanInlineMarkdown(roleMatch[1]);
    } else if (headlineMatch) {
      headline = headlineMatch[1].trim();
    } else {
      headerLines.push(inline);
    }
  }
  if (!name || !role || firstSectionIndex < 0) {
    throw new Error('CV header is missing a name, role, or sections.');
  }

  const sections: CvSection[] = [];
  let section: CvSection | undefined;
  let blockIndex = 0;
  let index = firstSectionIndex;

  const pushParagraph = (paragraphLines: string[]): void => {
    if (!section || paragraphLines.length === 0) return;
    const text = cleanInlineMarkdown(paragraphLines.join(' '));
    if (text) section.blocks.push({ id: `${section.id}-block-${blockIndex++}`, type: 'paragraph', text });
  };

  while (index < lines.length) {
    const line = lines[index].trim();
    const heading = line.match(/^(#{2,4})\s+(.+)$/);
    if (heading?.[1].length === 2) {
      const sectionTitle = cleanInlineMarkdown(heading[2]);
      section = { id: sectionId(sectionTitle, sections.length), title: sectionTitle, blocks: [] };
      if (sections.some((item) => item.id === section?.id)) {
        throw new Error(`Duplicate CV section: ${sectionTitle}`);
      }
      sections.push(section);
      blockIndex = 0;
      index += 1;
      continue;
    }

    if (!section) {
      index += 1;
      continue;
    }

    if (heading && (heading[1].length === 3 || heading[1].length === 4)) {
      section.blocks.push({
        id: `${section.id}-block-${blockIndex++}`,
        type: 'subheading',
        level: heading[1].length as 3 | 4,
        text: cleanInlineMarkdown(heading[2]),
      });
      index += 1;
      continue;
    }

    if (/^[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index])) {
        items.push(cleanInlineMarkdown(lines[index].replace(/^\s*[-*+]\s+/, '')));
        index += 1;
      }
      section.blocks.push({ id: `${section.id}-block-${blockIndex++}`, type: 'list', items });
      continue;
    }

    if (!line) {
      index += 1;
      continue;
    }

    const paragraphLines = [line];
    index += 1;
    while (index < lines.length) {
      const next = lines[index].trim();
      if (!next || /^(#{2,4})\s+/.test(next) || /^[-*+]\s+/.test(next)) break;
      paragraphLines.push(next);
      index += 1;
    }
    pushParagraph(paragraphLines);
  }

  return { locale, name, role, headline, headerLines, sections };
}

function structureSignature(projection: CvLocaleProjection): string {
  return JSON.stringify(
    projection.sections.map((section) => ({
      id: section.id,
      blocks: section.blocks.map((block) => ({
        id: block.id,
        type: block.type,
        level: block.type === 'subheading' ? block.level : undefined,
        itemCount: block.type === 'list' ? block.items.length : undefined,
      })),
    })),
  );
}

function entityHeadingSignature(projection: CvLocaleProjection): string {
  return JSON.stringify(
    projection.sections.map((section) => ({
      id: section.id,
      headings: section.blocks
        .filter((block): block is Extract<CvBlock, { type: 'subheading' }> => block.type === 'subheading')
        .map((block) => ({ level: block.level, text: block.text })),
    })),
  );
}

function hasReorderedListItems(next: CvLocaleProjection, previous: CvLocaleProjection): boolean {
  return next.sections.some((section, sectionIndex) => {
    const oldSection = previous.sections[sectionIndex];
    if (!oldSection) return false;
    return section.blocks.some((block, blockIndex) => {
      const oldBlock = oldSection.blocks[blockIndex];
      if (block.type !== 'list' || oldBlock?.type !== 'list') return false;
      const oldItems = [...oldBlock.items].sort();
      const newItems = [...block.items].sort();
      return oldItems.length === newItems.length && oldItems.every((item, index) => item === newItems[index]) &&
        oldBlock.items.some((item, index) => item !== block.items[index]);
    });
  });
}

function assertSameStructure(projections: CvLocaleProjection[]): void {
  if (projections.length < 2) return;
  const signature = structureSignature(projections[0]);
  for (const projection of projections.slice(1)) {
    if (structureSignature(projection) !== signature) {
      throw new Error('CV sections, headings, or list structure differ between locales. Import all three locales together.');
    }
  }
}

function mergeProjections(projections: Record<Locale, CvLocaleProjection>): CvDocument {
  const en = projections.en;
  const ru = projections.ru;
  const es = projections.es;
  assertSameStructure([en, ru, es]);

  const sections: CvDocument['sections'] = en.sections.map((section, sectionIndex) => {
    const localizedSections = localeOrder.map((locale) => projections[locale].sections[sectionIndex]);
    return {
      id: section.id,
      title: {
        en: localizedSections[0].title,
        ru: localizedSections[1].title,
        es: localizedSections[2].title,
      },
      blocks: section.blocks.map((block, blockIndex): LocalizedCvBlock => {
        const localizedBlocks = localeOrder.map((locale) => projections[locale].sections[sectionIndex].blocks[blockIndex]);
        if (block.type === 'paragraph') {
          return {
            id: block.id,
            type: 'paragraph',
            text: {
              en: (localizedBlocks[0] as Extract<CvBlock, { type: 'paragraph' }>).text,
              ru: (localizedBlocks[1] as Extract<CvBlock, { type: 'paragraph' }>).text,
              es: (localizedBlocks[2] as Extract<CvBlock, { type: 'paragraph' }>).text,
            },
          };
        }
        if (block.type === 'list') {
          return {
            id: block.id,
            type: 'list',
            items: {
              en: (localizedBlocks[0] as Extract<CvBlock, { type: 'list' }>).items,
              ru: (localizedBlocks[1] as Extract<CvBlock, { type: 'list' }>).items,
              es: (localizedBlocks[2] as Extract<CvBlock, { type: 'list' }>).items,
            },
          };
        }
        return {
          id: block.id,
          type: 'subheading',
          level: block.level,
          text: {
            en: (localizedBlocks[0] as Extract<CvBlock, { type: 'subheading' }>).text,
            ru: (localizedBlocks[1] as Extract<CvBlock, { type: 'subheading' }>).text,
            es: (localizedBlocks[2] as Extract<CvBlock, { type: 'subheading' }>).text,
          },
        };
      }),
    };
  });

  return {
    schemaVersion: 1,
    profile: {
      name: { en: en.name, ru: ru.name, es: es.name },
      role: { en: en.role, ru: ru.role, es: es.role },
      headline: { en: en.headline ?? null, ru: ru.headline ?? null, es: es.headline ?? null },
      headerLines: { en: en.headerLines, ru: ru.headerLines, es: es.headerLines },
    },
    sections,
  };
}

function projectLocale(document: CvDocument, locale: Locale): CvLocaleProjection {
  return {
    locale,
    name: document.profile.name[locale],
    role: document.profile.role[locale],
    headline: document.profile.headline[locale] ?? undefined,
    headerLines: document.profile.headerLines[locale],
    sections: document.sections.map((section) => ({
      id: section.id,
      title: section.title[locale],
      blocks: section.blocks.map((block): CvBlock => {
        if (block.type === 'paragraph') return { id: block.id, type: 'paragraph', text: block.text[locale] };
        if (block.type === 'list') return { id: block.id, type: 'list', items: block.items[locale] };
        return { id: block.id, type: 'subheading', level: block.level, text: block.text[locale] };
      }),
    })),
  };
}

function seedDirectory(): string {
  if (process.env.CV_SEED_DIR) return resolve(process.env.CV_SEED_DIR);
  const candidates = [resolve(process.cwd(), 'cv'), resolve(process.cwd(), '../cv'), resolve(process.cwd(), '../../cv')];
  const found = candidates.find((candidate) => existsSync(resolve(candidate, 'V4_EN.md')));
  if (!found) throw new Error('CV seed files are missing. Set CV_SEED_DIR to the directory containing V4_EN.md, V4_RU.md, and V4_ES.md.');
  return found;
}

function readSeedProjections(): Record<Locale, CvLocaleProjection> {
  const directory = seedDirectory();
  const read = (locale: Locale): CvLocaleProjection =>
    parseLocaleMarkdown(locale, readFileSync(resolve(directory, `V4_${locale.toUpperCase()}.md`), 'utf8'));
  const projections = { en: read('en'), ru: read('ru'), es: read('es') };
  assertSameStructure([projections.en, projections.ru, projections.es]);
  return projections;
}

function ensureSeeded(): PublishedCv {
  initDatabase();
  const db = getDb();
  const current = db.prepare("SELECT schema_version, content_json, updated_at, revision FROM cv_documents WHERE id = 'main'").get() as
    | { schema_version: number; content_json: string; updated_at: string; revision: number }
    | undefined;

  if (current) {
    return { updatedAt: current.updated_at, revision: current.revision, content: JSON.parse(current.content_json) as CvDocument };
  }

  const projections = readSeedProjections();
  const content = mergeProjections(projections);
  const updatedAt = new Date().toISOString();
  const seed = db.transaction(() => {
    db.prepare(`INSERT INTO cv_documents (id, schema_version, content_json, updated_at, revision)
      VALUES ('main', ?, ?, ?, 1)
      ON CONFLICT(id) DO NOTHING`).run(content.schemaVersion, JSON.stringify(content), updatedAt);
    const insertSource = db.prepare(`INSERT INTO cv_sources (locale, source_markdown, updated_at, revision)
      VALUES (?, ?, ?, 1) ON CONFLICT(locale) DO NOTHING`);
    for (const locale of localeOrder) {
      insertSource.run(locale, readFileSync(resolve(seedDirectory(), `V4_${locale.toUpperCase()}.md`), 'utf8'), updatedAt);
    }
  });
  seed();

  const seeded = db.prepare("SELECT schema_version, content_json, updated_at, revision FROM cv_documents WHERE id = 'main'").get() as
    | { schema_version: number; content_json: string; updated_at: string; revision: number }
    | undefined;
  if (!seeded) throw new Error('Could not seed the CV document.');
  return { updatedAt: seeded.updated_at, revision: seeded.revision, content: JSON.parse(seeded.content_json) as CvDocument };
}

export function getCvDocument(): PublishedCv {
  return ensureSeeded();
}

export function getPublishedCv(locale: Locale): CvLocaleProjection {
  if (!isLocale(locale)) throw new Error('Unsupported CV locale.');
  return projectLocale(ensureSeeded().content, locale);
}

function previewProjection(projection: CvLocaleProjection, current: PublishedCv): ImportPreview {
  const currentProjection = projectLocale(current.content, projection.locale);
  const structureChanged =
    structureSignature(projection) !== structureSignature(currentProjection) ||
    entityHeadingSignature(projection) !== entityHeadingSignature(currentProjection) ||
    hasReorderedListItems(projection, currentProjection);
  if (structureChanged) {
    return {
      ok: false,
      errors: ['This import changes the section, entity heading, or list structure. Upload EN, RU, and ES together to change structure or rename/reorder employers, roles, and projects.'],
      structureChanged: true,
      projection,
    };
  }

  let changedBlockCount = 0;
  for (let sectionIndex = 0; sectionIndex < projection.sections.length; sectionIndex += 1) {
    const next = projection.sections[sectionIndex];
    const previous = currentProjection.sections[sectionIndex];
    if (next.title !== previous.title) changedBlockCount += 1;
    for (let blockIndex = 0; blockIndex < next.blocks.length; blockIndex += 1) {
      if (JSON.stringify(next.blocks[blockIndex]) !== JSON.stringify(previous.blocks[blockIndex])) changedBlockCount += 1;
    }
  }
  if (projection.name !== currentProjection.name || projection.role !== currentProjection.role || projection.headline !== currentProjection.headline) {
    changedBlockCount += 1;
  }

  return { ok: true, errors: [], structureChanged: false, projection, changedBlockCount };
}

function editorStructureMatches(projection: CvLocaleProjection, currentProjection: CvLocaleProjection): boolean {
  return structureSignature(projection) === structureSignature(currentProjection);
}

export function previewCvEditorProjection(locale: Locale, projection: CvLocaleProjection): ImportPreview {
  try {
    if (!isLocale(locale) || projection.locale !== locale) throw new Error('Unsupported CV locale.');
    const current = ensureSeeded();
    const currentProjection = projectLocale(current.content, locale);
    if (!editorStructureMatches(projection, currentProjection)) {
      return {
        ok: false,
        errors: ['The editor cannot add, remove, reorder, or change the type of CV sections or fields. Refresh the editor and try again.'],
        structureChanged: true,
        projection,
      };
    }

    let changedBlockCount = 0;
    if (projection.name !== currentProjection.name || projection.role !== currentProjection.role ||
      projection.headline !== currentProjection.headline || JSON.stringify(projection.headerLines) !== JSON.stringify(currentProjection.headerLines)) {
      changedBlockCount += 1;
    }
    for (let sectionIndex = 0; sectionIndex < projection.sections.length; sectionIndex += 1) {
      const next = projection.sections[sectionIndex];
      const previous = currentProjection.sections[sectionIndex];
      if (next.title !== previous.title) changedBlockCount += 1;
      for (let blockIndex = 0; blockIndex < next.blocks.length; blockIndex += 1) {
        if (JSON.stringify(next.blocks[blockIndex]) !== JSON.stringify(previous.blocks[blockIndex])) changedBlockCount += 1;
      }
    }
    return { ok: true, errors: [], structureChanged: false, projection, changedBlockCount };
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : 'Could not validate these CV changes.'], structureChanged: false };
  }
}

export function previewCvImport(locale: Locale, markdown: string): ImportPreview {
  try {
    if (!isLocale(locale)) throw new Error('Unsupported CV locale.');
    return previewProjection(parseLocaleMarkdown(locale, markdown), ensureSeeded());
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : 'Could not parse CV Markdown.'],
      structureChanged: false,
    };
  }
}

function replaceLocale(document: CvDocument, projection: CvLocaleProjection): CvDocument {
  const locale = projection.locale;
  const preview = previewProjection(projection, { content: document, revision: 1, updatedAt: '' });
  if (!preview.ok) throw new Error(preview.errors.join(' '));

  const sections = document.sections.map((section, sectionIndex) => {
    const incoming = projection.sections[sectionIndex];
    return {
      ...section,
      title: { ...section.title, [locale]: incoming.title },
      blocks: section.blocks.map((block, blockIndex) => {
        const translated = incoming.blocks[blockIndex];
        if (block.type === 'paragraph' && translated.type === 'paragraph') {
          return { ...block, text: { ...block.text, [locale]: translated.text } };
        }
        if (block.type === 'list' && translated.type === 'list') {
          return { ...block, items: { ...block.items, [locale]: translated.items } };
        }
        if (block.type === 'subheading' && translated.type === 'subheading') {
          return { ...block, text: { ...block.text, [locale]: translated.text } };
        }
        throw new Error(`Block structure mismatch in ${section.id}.`);
      }),
    };
  });

  return {
    schemaVersion: 1,
    profile: {
      name: { ...document.profile.name, [locale]: projection.name },
      role: { ...document.profile.role, [locale]: projection.role },
      headline: { ...document.profile.headline, [locale]: projection.headline ?? null },
      headerLines: { ...document.profile.headerLines, [locale]: projection.headerLines },
    },
    sections,
  };
}

function replaceEditorLocale(document: CvDocument, projection: CvLocaleProjection): CvDocument {
  const locale = projection.locale;
  const currentProjection = projectLocale(document, locale);
  if (!editorStructureMatches(projection, currentProjection)) {
    throw new Error('The editor cannot change CV structure. Refresh the editor and try again.');
  }
  const sections = document.sections.map((section, sectionIndex) => {
    const incoming = projection.sections[sectionIndex];
    return {
      ...section,
      title: { ...section.title, [locale]: incoming.title },
      blocks: section.blocks.map((block, blockIndex) => {
        const translated = incoming.blocks[blockIndex];
        if (block.type === 'paragraph' && translated.type === 'paragraph') {
          return { ...block, text: { ...block.text, [locale]: translated.text } };
        }
        if (block.type === 'list' && translated.type === 'list') {
          return { ...block, items: { ...block.items, [locale]: translated.items } };
        }
        if (block.type === 'subheading' && translated.type === 'subheading') {
          return { ...block, text: { ...block.text, [locale]: translated.text } };
        }
        throw new Error(`Block structure mismatch in ${section.id}.`);
      }),
    };
  });
  return {
    schemaVersion: 1,
    profile: {
      name: { ...document.profile.name, [locale]: projection.name },
      role: { ...document.profile.role, [locale]: projection.role },
      headline: { ...document.profile.headline, [locale]: projection.headline ?? null },
      headerLines: { ...document.profile.headerLines, [locale]: projection.headerLines },
    },
    sections,
  };
}

function recordRevision(actorEmail: string | null, current: PublishedCv, sourceMarkdownSnapshot: string): void {
  getDb().prepare(`INSERT INTO content_revisions
    (id, entity_type, entity_id, content_json, source_markdown, created_at, actor_email)
    VALUES (?, 'cv', 'main', ?, ?, ?, ?)`)
    .run(randomUUID(), JSON.stringify(current.content), sourceMarkdownSnapshot, new Date().toISOString(), actorEmail);
}

function getSourceSnapshot(): string {
  const rows = getDb().prepare('SELECT locale, source_markdown FROM cv_sources ORDER BY locale').all() as Array<{
    locale: Locale;
    source_markdown: string;
  }>;
  return JSON.stringify(Object.fromEntries(rows.map((row) => [row.locale, row.source_markdown])));
}

export function publishCvImport(locale: Locale, markdown: string, actorEmail: string): PublishedCv {
  const preview = previewCvImport(locale, markdown);
  if (!preview.ok || !preview.projection) throw new Error(preview.errors.join(' '));

  const db = getDb();
  const publish = db.transaction(() => {
    const current = ensureSeeded();
    const content = replaceLocale(current.content, preview.projection as CvLocaleProjection);
    const timestamp = new Date().toISOString();
    recordRevision(actorEmail, current, getSourceSnapshot());
    db.prepare(`UPDATE cv_documents SET content_json = ?, updated_at = ?, revision = revision + 1
      WHERE id = 'main'`).run(JSON.stringify(content), timestamp);
    db.prepare(`INSERT INTO cv_sources (locale, source_markdown, updated_at, revision)
      VALUES (?, ?, ?, 1)
      ON CONFLICT(locale) DO UPDATE SET source_markdown = excluded.source_markdown,
        updated_at = excluded.updated_at, revision = cv_sources.revision + 1`).run(locale, markdown, timestamp);
    const row = db.prepare("SELECT revision FROM cv_documents WHERE id = 'main'").get() as { revision: number };
    return { updatedAt: timestamp, revision: row.revision, content };
  });
  return publish.immediate();
}

export function publishCvEditorProjection(
  locale: Locale,
  projection: CvLocaleProjection,
  sourceMarkdown: string,
  actorEmail: string,
): PublishedCv {
  const preview = previewCvEditorProjection(locale, projection);
  if (!preview.ok || !preview.projection) throw new Error(preview.errors.join(' '));
  if (Buffer.byteLength(sourceMarkdown, 'utf8') > 1024 * 1024) throw new Error('CV Markdown exceeds the 1 MiB upload limit.');

  const db = getDb();
  const publish = db.transaction(() => {
    const current = ensureSeeded();
    const content = replaceEditorLocale(current.content, preview.projection as CvLocaleProjection);
    const timestamp = new Date().toISOString();
    recordRevision(actorEmail, current, getSourceSnapshot());
    db.prepare(`UPDATE cv_documents SET content_json = ?, updated_at = ?, revision = revision + 1
      WHERE id = 'main'`).run(JSON.stringify(content), timestamp);
    db.prepare(`INSERT INTO cv_sources (locale, source_markdown, updated_at, revision)
      VALUES (?, ?, ?, 1)
      ON CONFLICT(locale) DO UPDATE SET source_markdown = excluded.source_markdown,
        updated_at = excluded.updated_at, revision = cv_sources.revision + 1`).run(locale, sourceMarkdown, timestamp);
    const row = db.prepare("SELECT revision FROM cv_documents WHERE id = 'main'").get() as { revision: number };
    return { updatedAt: timestamp, revision: row.revision, content };
  });
  return publish.immediate();
}

export function previewCvBatchImport(sources: Partial<Record<Locale, string>>): ImportPreview {
  try {
    if (!localeOrder.every((locale) => typeof sources[locale] === 'string')) {
      throw new Error('A structural CV change requires EN, RU, and ES Markdown files together.');
    }
    const projections = {
      en: parseLocaleMarkdown('en', sources.en as string),
      ru: parseLocaleMarkdown('ru', sources.ru as string),
      es: parseLocaleMarkdown('es', sources.es as string),
    };
    assertSameStructure([projections.en, projections.ru, projections.es]);
    const current = ensureSeeded();
    const structureChanged = localeOrder.some((locale) => {
      const previous = projectLocale(current.content, locale);
      const next = projections[locale];
      return structureSignature(previous) !== structureSignature(next) ||
        entityHeadingSignature(previous) !== entityHeadingSignature(next) ||
        hasReorderedListItems(next, previous);
    });
    return {
      ok: true,
      errors: [],
      structureChanged,
      projection: projections.en,
      projections,
      changedBlockCount: localeOrder.reduce((total, locale) => total + (previewProjection(projections[locale], current).changedBlockCount ?? 0), 0),
    };
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : 'Could not parse CV Markdown.'], structureChanged: true };
  }
}

export function publishCvBatchImport(sources: Record<Locale, string>, actorEmail: string): PublishedCv {
  const preview = previewCvBatchImport(sources);
  if (!preview.ok) throw new Error(preview.errors.join(' '));

  const projections = {
    en: parseLocaleMarkdown('en', sources.en),
    ru: parseLocaleMarkdown('ru', sources.ru),
    es: parseLocaleMarkdown('es', sources.es),
  };
  const content = mergeProjections(projections);
  const db = getDb();
  const publish = db.transaction(() => {
    const current = ensureSeeded();
    const timestamp = new Date().toISOString();
    recordRevision(actorEmail, current, getSourceSnapshot());
    db.prepare(`UPDATE cv_documents SET content_json = ?, updated_at = ?, revision = revision + 1
      WHERE id = 'main'`).run(JSON.stringify(content), timestamp);
    const insertSource = db.prepare(`INSERT INTO cv_sources (locale, source_markdown, updated_at, revision)
      VALUES (?, ?, ?, 1)
      ON CONFLICT(locale) DO UPDATE SET source_markdown = excluded.source_markdown,
        updated_at = excluded.updated_at, revision = cv_sources.revision + 1`);
    for (const locale of localeOrder) insertSource.run(locale, sources[locale], timestamp);
    const row = db.prepare("SELECT revision FROM cv_documents WHERE id = 'main'").get() as { revision: number };
    return { updatedAt: timestamp, revision: row.revision, content };
  });
  return publish.immediate();
}
