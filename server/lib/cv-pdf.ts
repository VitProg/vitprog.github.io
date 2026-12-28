import { existsSync } from 'node:fs';
import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import { getCvDocument, getPublishedCv, type CvLocaleProjection, type Locale } from './cv';

const margin = 44;
const ink = '#18252c';
const muted = '#4d5e66';
const accent = '#17666a';
const cache = new Map<Locale, { revision: number; bytes: Promise<Buffer> }>();

export function cvPdfFonts(): [string, string] {
  const windows = join(process.env.WINDIR ?? 'C:/Windows', 'Fonts');
  const candidates: [string | undefined, string | undefined][] = [
    [process.env.CV_PDF_FONT, process.env.CV_PDF_FONT_BOLD],
    [join(windows, 'arial.ttf'), join(windows, 'arialbd.ttf')],
    [
      '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
      '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    ],
  ];

  for (const [regular, bold] of candidates) {
    if (regular && bold && existsSync(regular) && existsSync(bold)) {
      return [regular, bold];
    }
  }

  throw new Error('Configure CV_PDF_FONT and CV_PDF_FONT_BOLD or install DejaVu Sans.');
}

export function cvPdfSectionLabels(locale: Locale) {
  if (locale === 'ru') {
    return {
      contact: 'Контакты',
      about: 'О себе',
      experience: 'Опыт',
      projects: 'Избранные проекты',
      education: 'Образование',
      certifications: 'Обучение и сертификаты',
      languages: 'Языки',
      skills: 'Навыки',
      technologies: 'Технологии',
      topSkills: 'Ключевые навыки',
      verify: 'Проверить сертификат',
    };
  }
  if (locale === 'es') {
    return {
      contact: 'Contacto',
      about: 'Sobre mí',
      experience: 'Experiencia',
      projects: 'Proyectos destacados',
      education: 'Formación académica',
      certifications: 'Formación y certificaciones',
      languages: 'Idiomas',
      skills: 'Competencias',
      technologies: 'Tecnologías',
      topSkills: 'Competencias principales',
      verify: 'Verificar certificado',
    };
  }
  return {
    contact: 'Contact',
    about: 'About',
    experience: 'Experience',
    projects: 'Selected Projects',
    education: 'Education',
    certifications: 'Licenses & Certifications',
    languages: 'Languages',
    skills: 'Skills',
    technologies: 'Technologies',
    topSkills: 'Top skills',
    verify: 'Verify certificate',
  };
}

export function cvPdfContacts(cv: CvLocaleProjection) {
  return cv.contacts.filter((item) =>
    /mail|phone|телефон|correo|teléfono|portfolio|портфолио|portafolio|linkedin|github/i.test(
      item.label,
    ),
  );
}

export function cvPdfContactLine(cv: CvLocaleProjection): string {
  return cvPdfContacts(cv)
    .map((item) => item.value.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))
    .join(' | ');
}

function renderCv(cv: CvLocaleProjection): Promise<Buffer> {
  const [regular, bold] = cvPdfFonts();
  const doc = new PDFDocument({
    size: 'A4',
    margin,
    bufferPages: true,
    font: regular,
    info: { Title: `${cv.name} — ${cv.role}`, Author: cv.name },
  });
  doc.registerFont('Regular', regular).registerFont('Bold', bold);

  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const width = doc.page.width - margin * 2;
  const labels = cvPdfSectionLabels(cv.locale);

  function keepTogether(height: number) {
    if (doc.y > margin && doc.y + height > doc.page.height - margin) {
      doc.addPage();
    }
  }

  function text(
    value: string,
    size = 10,
    color = ink,
    weight: 'Regular' | 'Bold' = 'Regular',
    gap = 4,
    indent = 0,
    link?: string,
  ) {
    if (!value) {
      return;
    }
    doc.font(weight).fontSize(size).fillColor(color);
    const options = { width: width - indent, lineGap: 2, ...(link ? { link } : {}) };
    keepTogether(doc.heightOfString(value, options));
    doc.text(value, margin + indent, doc.y, options);
    doc.y += gap;
  }

  function heading(value: string) {
    keepTogether(25);
    doc.y += 10;
    text(value, 15, accent, 'Bold', 6);
  }

  function bullet(value: string) {
    text(`•  ${value}`, 10, ink, 'Regular', 3, 10);
  }

  function dateRange(start: string, end: string) {
    return [start, end].filter(Boolean).join(' – ');
  }

  text(cv.name, 28, ink, 'Bold', 3);
  text(cv.role, 14, accent, 'Bold', 8);
  if (cv.headline) {
    text(cv.headline, 10, ink, 'Regular', 5);
  }
  for (const line of cv.headerLines) {
    text(line, 9.5, muted);
  }

  text(cvPdfContactLine(cv), 8.5, accent, 'Regular', 2);

  heading(labels.about);
  for (const paragraph of cv.about) {
    text(paragraph);
  }

  heading(labels.experience);
  for (const job of cv.experience) {
    const title = [job.company, job.title].filter(Boolean).join(' — ');
    keepTogether(28);
    text(title, 12, ink, 'Bold', 2);
    const meta = [job.employmentType, dateRange(job.start, job.end), job.location, job.domain]
      .filter(Boolean)
      .join(' · ');
    if (meta) {
      text(meta, 9, muted, 'Regular', 4);
    }
    if (job.description) {
      text(job.description);
    }

    for (const role of job.roles) {
      const roleTitle = [role.title, dateRange(role.start, role.end)].filter(Boolean).join(' · ');
      const isCompanyTitle =
        job.roles.length === 1 &&
        role.title === job.title &&
        role.start === job.start &&
        role.end === job.end;
      if (roleTitle && !isCompanyTitle) {
        text(roleTitle, 10.5, ink, 'Bold', 3, 6);
      }
      if (role.description) {
        text(role.description, 10, ink, 'Regular', 4, isCompanyTitle ? 0 : 6);
      }
      for (const achievement of role.achievements) {
        bullet(achievement);
      }
      for (const material of role.materials ?? []) {
        const target = material.url || (material.assetId ? `/cv-assets/${material.assetId}` : '');
        const link = target ? new URL(target, 'https://vikbite.eu').href : undefined;
        text(
          [material.title, material.caption].filter(Boolean).join(' — '),
          9,
          accent,
          'Regular',
          2,
          0,
          link,
        );
      }
    }

    for (const material of job.materials ?? []) {
      const target = material.url || (material.assetId ? `/cv-assets/${material.assetId}` : '');
      const link = target ? new URL(target, 'https://vikbite.eu').href : undefined;
      text(
        [material.title, material.caption].filter(Boolean).join(' — '),
        9,
        accent,
        'Regular',
        2,
        0,
        link,
      );
    }
    if (job.technologies.length) {
      text(`${labels.technologies}: ${job.technologies.join(', ')}`, 9, muted, 'Regular', 5);
    }
  }

  if (cv.projects.length) {
    heading(labels.projects);
    for (const project of cv.projects) {
      text([project.title, project.tagline].filter(Boolean).join(' — '), 11, ink, 'Bold', 3);
      if (project.description) {
        text(project.description);
      }
      if (project.technologies.length) {
        text(`${labels.technologies}: ${project.technologies.join(', ')}`, 9, muted, 'Regular', 3);
      }
      for (const link of project.links) {
        text(link.label || link.url, 9, accent, 'Regular', 2, 0, link.url);
      }
    }
  }

  if (cv.education.length) {
    heading(labels.education);
    for (const item of cv.education) {
      text(item.institution, 10.5, ink, 'Bold', 2);
      if (item.program) {
        text(item.program);
      }
      if (dateRange(item.start, item.end)) {
        text(dateRange(item.start, item.end), 9, muted, 'Regular', 2);
      }
      if (item.details) {
        text(item.details);
      }
    }
  }

  if (cv.certifications.length) {
    heading(labels.certifications);
    for (const item of cv.certifications) {
      text(item.name, 10.5, ink, 'Bold', 2);
      const metadata = [item.provider, item.workload, item.issued, item.credentialId]
        .filter(Boolean)
        .join(' · ');
      if (metadata) {
        text(metadata, 9, muted, 'Regular', 2);
      }
      if (item.imageAssetId) {
        text(
          item.name,
          9,
          accent,
          'Regular',
          3,
          0,
          `https://vikbite.eu/cv-assets/${item.imageAssetId}`,
        );
      }
      if (item.verificationUrl) {
        text(labels.verify, 9, accent, 'Regular', 3, 0, item.verificationUrl);
      }
    }
  }

  if (cv.languages.length) {
    heading(labels.languages);
    for (const language of cv.languages) {
      text([language.name, language.proficiency].filter(Boolean).join(' — '), 10);
    }
  }

  if (cv.skillGroups.length || cv.topSkills.length) {
    heading(labels.skills);
    if (cv.topSkills.length) {
      text(`${labels.topSkills}: ${cv.topSkills.join(' · ')}`, 10, ink, 'Bold');
    }
    for (const group of cv.skillGroups) {
      text(`${group.category}: ${group.skills.join(', ')}`);
    }
  }

  const pages = doc.bufferedPageRange();
  for (let index = 0; index < pages.count; index += 1) {
    doc.switchToPage(pages.start + index);
    // Footers are inside the bottom margin. Disable the body boundary while
    // placing them so PDFKit cannot flow each page number onto a new page.
    const bottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    try {
      doc
        .font('Regular')
        .fontSize(8)
        .fillColor(muted)
        .text(`${index + 1} / ${pages.count}`, margin, doc.page.height - 29, {
          width,
          align: 'right',
          lineBreak: false,
          height: 14,
        });
    } finally {
      doc.page.margins.bottom = bottomMargin;
    }
  }

  doc.end();
  return result;
}

export function getCvPdf(locale: Locale): Promise<Buffer> {
  const { revision } = getCvDocument();
  const previous = cache.get(locale);
  if (previous?.revision === revision) {
    return previous.bytes;
  }

  const bytes = renderCv(getPublishedCv(locale));
  cache.set(locale, { revision, bytes });
  void bytes.catch(() => {
    if (cache.get(locale)?.bytes === bytes) {
      cache.delete(locale);
    }
  });
  return bytes;
}
