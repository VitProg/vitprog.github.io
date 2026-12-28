import PDFDocument from 'pdfkit';
import type {
  CvExperience,
  CvExperienceRole,
  CvLocaleProjection,
  Locale,
} from '../../app/types/content';
import { getCvDocument, getPublishedCv } from './cv';
import { cvPdfContactLine, cvPdfFonts, cvPdfSectionLabels } from './cv-pdf';

const cache = new Map<Locale, { revision: number; bytes: Promise<Buffer> }>();
const primary = /^(Fundraise Up|KIVORK|Leroy Merlin)$/i;
function selected(job: CvExperience, role: CvExperienceRole, limit: number): string[] {
  const patterns = /Fundraise/i.test(job.company)
    ? /Feature Lead|P2P/i.test(role.title)
      ? [
          /10\+|10.*P2P|10.*функц/i,
          /NestJS/i,
          /Temporal/i,
          /Claude.*Skills|Skills.*Claude/i,
          /Vue/i,
          /Personal Event/i,
        ]
      : [
          /Checkout Modal/i,
          /DAF|donor.advised/i,
          /SDK/i,
          /Rsbuild/i,
          /standalone|independiente/i,
          /52/i,
          /SLO/i,
        ]
    : /KIVORK/i.test(job.company)
      ? [
          /6.*engineer|6.*инженер|6.*ingenier/i,
          /30\+/i,
          /25\s*%/i,
          /UI.?kit/i,
          /MobX/i,
          /CI\/CD/i,
          /Rsbuild/i,
        ]
      : /team lead/i.test(role.title)
        ? [/9.*engineer|9.*инженер|9.*ingenier/i, /3.*(?:senior|инженер|ingenier)/i, /SSR/i]
        : [
            /microfrontend|микрофронтенд/i,
            /50\s*%/i,
            /UI.?kit/i,
            /Lighthouse/i,
            /80\s*%/i,
            /Node/i,
          ];
  const indexes = new Set<number>();
  for (const pattern of patterns) {
    const index = role.achievements.findIndex((value) => pattern.test(value));
    if (index >= 0) {
      indexes.add(index);
    }
    if (indexes.size >= limit) {
      break;
    }
  }
  for (let index = 0; indexes.size < Math.min(limit, role.achievements.length); index++) {
    indexes.add(index);
  }
  return [...indexes]
    .sort((a, b) => a - b)
    .map((index) => {
      const value = role.achievements[index]!;
      if (/Temporal/i.test(value)) {
        const validationIndex = role.achievements.findIndex((item) => /10.*2[.,]5/.test(item));
        if (validationIndex >= 0 && !indexes.has(validationIndex)) {
          return `${value} ${role.achievements[validationIndex]}`;
        }
      }
      return value;
    });
}

type Ratios = readonly [number, number, number];
const ratioSteps: Ratios[] = Array.from(
  { length: 16 },
  (_, step) => [0.9, Math.max(0, 0.75 - step * 0.05), Math.max(0, 0.6 - step * 0.1)] as const,
);
function limitFor(job: CvExperience, role: CvExperienceRole, ratios: Ratios): number {
  const ratio = /Fundraise/i.test(job.company)
    ? ratios[0]
    : /KIVORK/i.test(job.company)
      ? ratios[1]
      : ratios[2];
  return role.achievements.length
    ? Math.max(1, Math.ceil(role.achievements.length * ratio - 1e-9))
    : 0;
}

function sentence(value: string): string {
  return value.match(/^.*?[.!?](?=\s|$)/s)?.[0] ?? value;
}
function render(cv: CvLocaleProjection, ratios: Ratios): Promise<{ bytes: Buffer; pages: number }> {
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
  for (const job of cv.experience.filter((item) => primary.test(item.company))) {
    const roles = job.roles.length
      ? job.roles
      : [
          {
            id: job.id,
            title: job.title,
            start: job.start,
            end: job.end,
            description: job.description,
            achievements: [],
          },
        ];
    for (const role of roles) {
      const description = /KIVORK/i.test(job.company)
        ? role.description
            .split('\n\n')
            .slice(1)
            .filter((paragraph) => !/^(Products|Продукты|Productos):/i.test(paragraph))
            .join('\n\n')
        : role.description;
      const highlights = selected(job, role, limitFor(job, role, ratios));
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
  const earlier = cv.experience.filter((item) => !primary.test(item.company));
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
      text(sentence(project.description), 9.5);
    }
  }
  const groups = cv.skillGroups
    .filter((group) =>
      /full.stack|full stack|architecture|архитектур|arquitect|^delivery|^постав|^entrega|ai.assist|ии|ia/i.test(
        group.category,
      ),
    )
    .slice(0, 4);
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
export function getShortCvPdf(locale: Locale): Promise<Buffer> {
  const revision = getCvDocument().revision;
  const previous = cache.get(locale);
  if (previous?.revision === revision) {
    return previous.bytes;
  }
  const bytes = (async () => {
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
        return fittedBytes;
      }
    }
    throw new Error(
      'Short CV cannot fit two pages while preserving 90% of the most recent experience.',
    );
  })();
  cache.set(locale, { revision, bytes });
  void bytes.catch(() => {
    if (cache.get(locale)?.bytes === bytes) {
      cache.delete(locale);
    }
  });
  return bytes;
}
