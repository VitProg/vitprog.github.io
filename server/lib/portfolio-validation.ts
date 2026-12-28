import type {
  Locale,
  PortfolioBlock,
  PortfolioLocaleContent,
  PortfolioPage,
} from '../../app/types/content';
import { locales } from './content-locales';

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
