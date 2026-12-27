import { existsSync } from 'node:fs';
import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import { getCvDocument, getPublishedCv, type CvLocaleProjection, type Locale } from './cv';

const margin = 44;
const ink = '#18252c';
const muted = '#4d5e66';
const accent = '#17666a';
const cache = new Map<Locale, { revision: number; bytes: Promise<Buffer> }>();

function fonts(): [string, string] {
  const windows = join(process.env.WINDIR ?? 'C:/Windows', 'Fonts');
  const candidates: [string | undefined, string | undefined][] = [
    [process.env.CV_PDF_FONT, process.env.CV_PDF_FONT_BOLD],
    [join(windows, 'arial.ttf'), join(windows, 'arialbd.ttf')],
    ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'],
  ];
  for (const [regular, bold] of candidates) {
    if (regular && bold && existsSync(regular) && existsSync(bold)) return [regular, bold];
  }
  throw new Error('Configure CV_PDF_FONT and CV_PDF_FONT_BOLD or install DejaVu Sans.');
}

function renderCv(cv: CvLocaleProjection): Promise<Buffer> {
  const [regular, bold] = fonts();
  const doc = new PDFDocument({ size: 'A4', margin, bufferPages: true, font: regular, info: {
    Title: `${cv.name} — ${cv.role}`, Author: cv.name,
  } });
  doc.registerFont('Regular', regular).registerFont('Bold', bold);
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const width = doc.page.width - margin * 2;

  function keepTogether(height: number) {
    if (doc.y > margin && doc.y + height > doc.page.height - margin) doc.addPage();
  }

  function text(value: string, size = 10, color = ink, weight = 'Regular', gap = 4, indent = 0, link?: string) {
    doc.font(weight).fontSize(size).fillColor(color);
    const options = { width: width - indent, lineGap: 2, ...(link ? { link } : {}) };
    keepTogether(doc.heightOfString(value, options));
    doc.text(value, margin + indent, doc.y, options);
    doc.y += gap;
  }

  function measuredText(value: string, size = 10, weight = 'Regular', indent = 0) {
    doc.font(weight).fontSize(size);
    return doc.heightOfString(value, { width: width - indent, lineGap: 2 });
  }

  function firstBodyHeight(block: CvLocaleProjection['sections'][number]['blocks'][number] | undefined) {
    if (!block) return 0;
    if (block.type === 'list') {
      const item = block.items[0];
      return item ? measuredText(`•  ${item}`, 10, 'Regular', 10) + 3 : 0;
    }
    if (block.type === 'subheading') {
      return measuredText(block.text, block.level === 3 ? 12 : 10.5, 'Bold') + 4;
    }
    return measuredText(block.text) + 4;
  }

  function sectionLeadHeight(blocks: CvLocaleProjection['sections'][number]['blocks']) {
    const first = blocks[0];
    if (first?.type === 'subheading') {
      return firstBodyHeight(first) + firstBodyHeight(blocks[1]);
    }
    return firstBodyHeight(first);
  }

  function renderContactText(value: string, weight = 'Regular') {
    const url = value.match(/https?:\/\/[^\s)]+/i)?.[0];
    const email = value.match(/[^\s:]+@[^\s:]+\.[^\s:]+/)?.[0];
    text(value, 9, muted, weight, 1, 0, url ?? (email ? `mailto:${email}` : undefined));
  }

  text(cv.name, 28, ink, 'Bold', 3);
  text(cv.role, 14, accent, 'Bold', 8);
  if (cv.headline) text(cv.headline, 10, ink, 'Regular', 5);
  for (const line of cv.headerLines) text(line, 9.5, muted);

  const contact = cv.sections.find((section) => section.id === 'contact');
  if (contact) {
    for (const block of contact.blocks) {
      if (block.type === 'list') {
        for (const item of block.items) renderContactText(item);
      } else {
        renderContactText(block.text, block.type === 'subheading' ? 'Bold' : 'Regular');
      }
    }
  }

  for (const section of cv.sections) {
    if (section.id === 'contact') continue;
    const titleHeight = measuredText(section.title, 15, 'Bold') + 6;
    keepTogether(10 + titleHeight + sectionLeadHeight(section.blocks));
    doc.y += 10;
    text(section.title, 15, accent, 'Bold', 6);
    for (let blockIndex = 0; blockIndex < section.blocks.length; blockIndex += 1) {
      const block = section.blocks[blockIndex];
      if (block.type === 'subheading') {
        keepTogether(firstBodyHeight(block) + firstBodyHeight(section.blocks[blockIndex + 1]));
        doc.y += 5;
        text(block.text, block.level === 3 ? 12 : 10.5, ink, 'Bold', 4);
      } else if (block.type === 'list') {
        for (const item of block.items) text(`•  ${item}`, 10, ink, 'Regular', 3, 10);
      } else {
        text(block.text);
      }
    }
  }

  const pages = doc.bufferedPageRange();
  for (let index = 0; index < pages.count; index += 1) {
    doc.switchToPage(pages.start + index);
    doc.font('Regular').fontSize(8).fillColor(muted)
      .text(`${index + 1} / ${pages.count}`, margin, doc.page.height - 29, { width, align: 'right', lineBreak: false });
  }
  doc.end();
  return result;
}

export function getCvPdf(locale: Locale): Promise<Buffer> {
  const { revision } = getCvDocument();
  const previous = cache.get(locale);
  if (previous?.revision === revision) return previous.bytes;

  const bytes = renderCv(getPublishedCv(locale));
  cache.set(locale, { revision, bytes });
  void bytes.catch(() => {
    if (cache.get(locale)?.bytes === bytes) cache.delete(locale);
  });
  return bytes;
}
