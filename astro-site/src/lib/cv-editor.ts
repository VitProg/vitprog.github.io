import { isLocale, type CvBlock, type CvLocaleProjection, type Locale } from './cv';

const MAX_SOURCE_BYTES = 1024 * 1024;

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object.`);
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string, required = true): string {
  if (typeof value !== 'string') throw new Error(`${label} must be text.`);
  const normalized = value.replace(/\r\n?/g, '\n').trim();
  if (required && !normalized) throw new Error(`${label} cannot be empty.`);
  if (normalized.length > 20_000) throw new Error(`${label} is too long.`);
  if (/<\/?[a-z][^>]*>/i.test(normalized)) throw new Error(`${label} cannot contain HTML tags.`);
  return normalized;
}

function id(value: unknown, label: string): string {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,119}$/i.test(value)) {
    throw new Error(`${label} has an invalid ID.`);
  }
  return value;
}

function escapeMarkdown(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/([`*_{}\[\]()#+.!-])/g, '\\$1')
    .replace(/\s*\n\s*/g, ' ');
}

function checkedBlock(value: unknown, sectionIndex: number, blockIndex: number): CvBlock {
  const item = record(value, `Section ${sectionIndex + 1}, block ${blockIndex + 1}`);
  const label = `Section ${sectionIndex + 1}, block ${blockIndex + 1}`;
  const blockId = id(item.id, `${label} ID`);
  if (item.type === 'paragraph') {
    return { id: blockId, type: 'paragraph', text: text(item.text, `${label} text`) };
  }
  if (item.type === 'subheading') {
    if (item.level !== 3 && item.level !== 4) throw new Error(`${label} has an unsupported heading level.`);
    return {
      id: blockId,
      type: 'subheading',
      level: item.level,
      text: text(item.text, `${label} text`),
    };
  }
  if (item.type === 'list') {
    if (!Array.isArray(item.items) || item.items.length === 0 || item.items.length > 200) {
      throw new Error(`${label} must contain between 1 and 200 list items.`);
    }
    return {
      id: blockId,
      type: 'list',
      items: item.items.map((entry, itemIndex) => text(entry, `${label}, item ${itemIndex + 1}`)),
    };
  }
  throw new Error(`${label} has an unsupported block type.`);
}

/** Validate an editor projection and serialize it to the same Markdown format used by imports. */
export function cvProjectionToMarkdown(localeValue: unknown, projectionValue: unknown): { locale: Locale; projection: CvLocaleProjection; markdown: string } {
  if (!isLocale(localeValue)) throw new Error('Unsupported CV locale.');
  const locale = localeValue;
  const projection = record(projectionValue, 'CV projection');
  if (projection.locale !== locale) throw new Error('Projection locale does not match the requested locale.');
  const name = text(projection.name, 'Name');
  const role = text(projection.role, 'Role');
  const headline = projection.headline == null ? '' : text(projection.headline, 'LinkedIn headline', false);
  if (!Array.isArray(projection.headerLines) || projection.headerLines.length > 20) {
    throw new Error('Header lines must be an array with no more than 20 entries.');
  }
  const headerLines = projection.headerLines
    .map((line, index) => text(line, `Header line ${index + 1}`, false))
    .filter(Boolean);
  if (!Array.isArray(projection.sections) || projection.sections.length === 0 || projection.sections.length > 50) {
    throw new Error('CV must contain between 1 and 50 sections.');
  }

  const sections = projection.sections.map((rawSection, sectionIndex) => {
    const section = record(rawSection, `Section ${sectionIndex + 1}`);
    const sectionId = id(section.id, `Section ${sectionIndex + 1} ID`);
    const title = text(section.title, `Section ${sectionIndex + 1} title`);
    if (!Array.isArray(section.blocks) || section.blocks.length > 500) {
      throw new Error(`Section ${sectionIndex + 1} blocks must be an array with no more than 500 entries.`);
    }
    const blocks = section.blocks.map((block, blockIndex) => checkedBlock(block, sectionIndex, blockIndex));
    return { id: sectionId, title, blocks };
  });

  const validatedProjection: CvLocaleProjection = {
    locale,
    name,
    role,
    headline: headline || undefined,
    headerLines,
    sections,
  };

  const lines = [`# ${escapeMarkdown(name)}`, `**${escapeMarkdown(role)}**`];
  if (headline) {
    const label = locale === 'ru' ? 'Заголовок LinkedIn' : locale === 'es' ? 'Titular de LinkedIn' : 'LinkedIn Headline';
    lines.push(`${label}: ${escapeMarkdown(headline)}`);
  }
  lines.push(...headerLines.map(escapeMarkdown));

  for (const section of sections) {
    lines.push('', `## ${escapeMarkdown(section.title)}`);
    for (const block of section.blocks) {
      if (block.type === 'paragraph') lines.push('', escapeMarkdown(block.text));
      else if (block.type === 'subheading') lines.push('', `${'#'.repeat(block.level)} ${escapeMarkdown(block.text)}`);
      else {
        for (const item of block.items) lines.push(`- ${escapeMarkdown(item)}`);
        lines.push('');
      }
    }
  }

  const markdown = `${lines.join('\n').trim()}\n`;
  if (Buffer.byteLength(markdown, 'utf8') > MAX_SOURCE_BYTES) throw new Error('CV content exceeds the 1 MiB limit.');
  return { locale, projection: validatedProjection, markdown };
}
