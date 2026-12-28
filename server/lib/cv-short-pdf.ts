import PDFDocument from 'pdfkit';
import type { CvLocaleProjection, Locale } from '../../app/types/content';
import {
  buildShortCvContent,
  ratioSteps,
  type Ratios,
  type ShortCvContent,
} from './cv-short-content';
import { getCvDocument, getPublishedCv } from './cv';
import { cvPdfContactLine, cvPdfFonts, cvPdfSectionLabels } from './cv-pdf';

interface ShortCvResult {
  bytes: Buffer;
  content: ShortCvContent;
}
const cache = new Map<Locale, { revision: number; result: Promise<ShortCvResult> }>();
function render(cv: CvLocaleProjection, ratios: Ratios): Promise<{ bytes: Buffer; pages: number }> {
  const content = buildShortCvContent(cv, ratios);
  cv = content.cv;
  const [regular, bold] = cvPdfFonts();
  const doc = new PDFDocument({
    size: 'A4',
    margin: 42,
    font: regular,
    bufferPages: true,
    info: { Title: `${cv.name} - ATS CV`, Author: cv.name },
  });
  doc.registerFont('Regular', regular).registerFont('Bold', bold);
  const labels = cvPdfSectionLabels(cv.locale);
  const wording = {
    en: {
      summary: 'SUMMARY',
      experience: 'PROFESSIONAL EXPERIENCE',
      earlier: 'EARLIER EXPERIENCE',
    },
    ru: { summary: 'ПРОФИЛЬ', experience: 'ПРОФЕССИОНАЛЬНЫЙ ОПЫТ', earlier: 'РАННИЙ ОПЫТ' },
    es: {
      summary: 'PERFIL',
      experience: 'EXPERIENCIA PROFESIONAL',
      earlier: 'EXPERIENCIA ANTERIOR',
    },
  }[cv.locale];
  const width = doc.page.width - 84;
  const chunks: Buffer[] = [];
  const result = new Promise<{ bytes: Buffer; pages: number }>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve({ bytes: Buffer.concat(chunks), pages: pageCount }));
    doc.on('error', reject);
  });
  let pageCount = 1;
  doc.on('pageAdded', () => pageCount++);
  function keep(height: number) {
    if (doc.y > 42 && doc.y + height > doc.page.height - 42) {
      doc.addPage();
    }
  }
  function text(
    value: string,
    size = 9.5,
    weight = 'Regular',
    color = '#18252c',
    gap = 1,
    link?: string,
  ) {
    if (!value) {
      return;
    }
    doc.font(weight).fontSize(size).fillColor(color);
    const options = { width, lineGap: 0.3, ...(link ? { link } : {}) };
    keep(doc.heightOfString(value, options));
    doc.text(value, 42, doc.y, options);
    doc.y += gap;
  }
  function heading(value: string) {
    keep(35);
    doc.y += 8;
    text(value.toLocaleUpperCase(cv.locale), 10, 'Bold', '#006a70', 3);
  }
  function range(start: string, end: string) {
    return [start, end].filter(Boolean).join(' - ');
  }
  text(cv.name, 24, 'Bold', '#18252c', 1);
  text(cv.role, 12, 'Regular', '#18252c', 6);
  text(cv.headerLines[0]?.split(' · ')[0] ?? '', 9.5);
  text(cvPdfContactLine(cv), 8.5, 'Regular', '#006a70', 2);
  heading(wording.summary);
  for (const paragraph of cv.about) {
    text(paragraph, 9.5, 'Regular', '#18252c', 4);
  }
  heading(wording.experience);
  for (const job of cv.experience) {
    for (const role of job.roles) {
      const description = role.description;
      const highlights = role.achievements;
      doc.font('Regular').fontSize(9.5);
      const descriptionHeight = description
        ? doc.heightOfString(description, { width, lineGap: 0.3 }) + 1
        : 0;
      const firstHighlightHeight = highlights[0]
        ? doc.heightOfString(`• ${highlights[0]}`, { width, lineGap: 0.3 })
        : 0;
      keep(52 + descriptionHeight + firstHighlightHeight);
      doc.y += 5;
      text(job.company, 10, 'Bold');
      text(role.title, 10);
      text(range(role.start || job.start, role.end || job.end), 9, 'Regular', '#4d5e66', 1);
      if (description) {
        text(description);
      }
      for (const value of highlights) {
        text(`• ${value}`, 9.5, 'Regular', '#18252c', 0.5);
      }
    }
  }
  const earlier = content.earlierExperience;
  if (earlier.length) {
    heading(wording.earlier);
    text(
      earlier
        .map(
          (job) =>
            `${job.company} (${range(job.start.match(/\d{4}/)?.[0] ?? job.start, job.end.match(/\d{4}/)?.[0] ?? job.end)})`,
        )
        .join('; ') + '.',
      9.5,
    );
  }
  if (cv.projects.length) {
    heading(labels.projects);
    for (const project of cv.projects) {
      keep(26);
      text(project.title, 9.5, 'Bold');
      text(project.description, 9.5);
    }
  }
  const groups = cv.skillGroups;
  if (groups.length) {
    heading(labels.skills);
    for (const group of groups) {
      text(`${group.category}: ${group.skills.slice(0, 12).join(', ')}`, 9.2);
    }
  }
  if (cv.education.length) {
    heading(labels.education);
    for (const item of cv.education) {
      text(
        [item.institution, item.program, range(item.start, item.end)].filter(Boolean).join(' | '),
        9.5,
      );
    }
  }
  if (cv.certifications.length) {
    heading(labels.certifications);
    text(
      cv.certifications
        .map((item) =>
          [item.name, item.provider, item.issued.match(/\d{4}/)?.[0]].filter(Boolean).join(' - '),
        )
        .join(' | '),
      9.5,
    );
  }
  if (cv.languages.length) {
    heading(labels.languages);
    text(cv.languages.map((item) => `${item.name} - ${item.proficiency}`).join(' | '), 9.5);
  }
  doc.end();
  return result;
}
function getShortCvResult(locale: Locale): Promise<ShortCvResult> {
  const revision = getCvDocument().revision;
  const previous = cache.get(locale);
  if (previous?.revision === revision) {
    return previous.result;
  }
  const result = (async () => {
    const cv = getPublishedCv(locale);
    for (const ratios of ratioSteps) {
      const output = await render(cv, ratios);
      if (output.pages <= 2) {
        let fittedRatios = ratios;
        let fittedBytes = output.bytes;
        // Fill remaining space in experience order, keeping the newer roles first.
        for (let company = 0; company < fittedRatios.length; company++) {
          for (
            let percent = Math.round(fittedRatios[company]! * 100) + 5;
            percent <= 100;
            percent += 5
          ) {
            const candidate: [number, number, number] = [...fittedRatios];
            candidate[company] = percent / 100;
            const expanded = await render(cv, candidate);
            if (expanded.pages > 2) {
              break;
            }
            fittedRatios = candidate;
            fittedBytes = expanded.bytes;
          }
        }
        return { bytes: fittedBytes, content: buildShortCvContent(cv, fittedRatios) };
      }
    }
    throw new Error(
      'Short CV cannot fit two pages while preserving 90% of the most recent experience.',
    );
  })();
  cache.set(locale, { revision, result });
  void result.catch(() => {
    if (cache.get(locale)?.result === result) {
      cache.delete(locale);
    }
  });
  return result;
}

export async function getShortCvPdf(locale: Locale): Promise<Buffer> {
  return (await getShortCvResult(locale)).bytes;
}

export async function getShortCvContent(locale: Locale): Promise<ShortCvContent> {
  return (await getShortCvResult(locale)).content;
}
