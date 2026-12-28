import { normalizeExperienceMedia, serializeExperienceMedia, validateCvAssetId } from './cv-media';
import type {
  CvCertification,
  CvContact,
  CvEducation,
  CvExperience,
  CvExperienceRole,
  CvLocaleProjection,
  CvProject,
  CvSkillGroup,
  Locale,
} from '../../app/types/content';
import { isLocale } from './cv';
import type { EarlierExperience } from './cv-short-content';

const MAX_SOURCE_BYTES = 1024 * 1024;
function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}
function text(value: unknown, label: string, required = false): string {
  if (typeof value !== 'string') {
    throw new Error(`${label} must be text.`);
  }
  const result = value.replace(/\r\n?/g, '\n').trim();
  if (required && !result) {
    throw new Error(`${label} cannot be empty.`);
  }
  if (result.length > 20_000 || /<\/?[a-z][^>]*>/i.test(result)) {
    throw new Error(`${label} is invalid or too long.`);
  }
  return result;
}
function id(value: unknown, label: string): string {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,119}$/i.test(value)) {
    throw new Error(`${label} has an invalid ID.`);
  }
  return value;
}
function list(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value) || value.length > 500) {
    throw new Error(`${label} must be a list with no more than 500 entries.`);
  }
  return value;
}
function strings(value: unknown, label: string): string[] {
  return list(value, label)
    .map((item, index) => text(item, `${label} ${index + 1}`))
    .filter(Boolean);
}
function url(value: unknown, label: string): string {
  const result = text(value, label);
  if (!result) {
    return '';
  }
  try {
    const parsed = new URL(result);
    if (!['http:', 'https:', 'mailto:'].includes(parsed.protocol)) {
      throw new Error();
    }
  } catch {
    throw new Error(`${label} must be an HTTP, HTTPS, or mailto URL.`);
  }
  return result;
}
function validateProjection(locale: Locale, value: unknown): CvLocaleProjection {
  const input = record(value, 'CV projection');
  if (input.locale !== locale || input.schemaVersion !== 2) {
    throw new Error('CV locale or schema version does not match.');
  }
  const contacts = list(input.contacts, 'Contacts').map((raw, i): CvContact => {
    const x = record(raw, `Contact ${i + 1}`);
    return {
      id: id(x.id, `Contact ${i + 1} ID`),
      label: text(x.label, `Contact ${i + 1} label`, true),
      value: text(x.value, `Contact ${i + 1} value`, true),
      ...(x.url ? { url: url(x.url, `Contact ${i + 1} URL`) } : {}),
    };
  });
  const experience = list(input.experience, 'Experience').map((raw, i): CvExperience => {
    const x = record(raw, `Experience ${i + 1}`);
    const roles = list(x.roles, `Experience ${i + 1} roles`).map((roleRaw, j): CvExperienceRole => {
      const r = record(roleRaw, `Experience ${i + 1} role ${j + 1}`);
      return {
        id: id(r.id, 'Role ID'),
        title: text(r.title, 'Role title', true),
        start: text(r.start, 'Role start'),
        end: text(r.end, 'Role end'),
        description: text(r.description, 'Role description'),
        achievements: strings(r.achievements, 'Role achievements'),
      };
    });
    return {
      id: id(x.id, 'Experience ID'),
      company: text(x.company, 'Company', true),
      title: text(x.title, 'Job title'),
      employmentType: text(x.employmentType, 'Employment type'),
      start: text(x.start, 'Employment start'),
      end: text(x.end, 'Employment end'),
      location: text(x.location, 'Location'),
      domain: text(x.domain, 'Domain'),
      description: text(x.description, 'Experience description'),
      roles,
      technologies: strings(x.technologies, 'Experience technologies'),
    };
  });
  normalizeExperienceMedia(experience, input.experience);
  const projects = list(input.projects, 'Projects').map((raw, i): CvProject => {
    const x = record(raw, `Project ${i + 1}`);
    const links = list(x.links, `Project ${i + 1} links`).map((linkRaw, j) => {
      const l = record(linkRaw, `Project ${i + 1} link ${j + 1}`);
      return {
        label: text(l.label, 'Project link label', true),
        url: url(l.url, 'Project link URL'),
      };
    });
    return {
      id: id(x.id, 'Project ID'),
      title: text(x.title, 'Project title', true),
      tagline: text(x.tagline, 'Project tagline'),
      description: text(x.description, 'Project description'),
      technologies: strings(x.technologies, 'Project technologies'),
      links,
    };
  });
  const education = list(input.education, 'Education').map((raw, i): CvEducation => {
    const x = record(raw, `Education ${i + 1}`);
    return {
      id: id(x.id, 'Education ID'),
      institution: text(x.institution, 'Institution', true),
      program: text(x.program, 'Program'),
      start: text(x.start, 'Education start'),
      end: text(x.end, 'Education end'),
      details: text(x.details, 'Education details'),
    };
  });
  const certifications = list(input.certifications, 'Certifications').map(
    (raw, i): CvCertification => {
      const x = record(raw, `Certification ${i + 1}`);
      return {
        id: id(x.id, 'Certification ID'),
        name: text(x.name, `Certification ${i + 1} name`, true),
        provider: text(x.provider, 'Certification provider'),
        workload: text(x.workload, 'Certification workload'),
        issued: text(x.issued, 'Certification issue date'),
        credentialId: text(x.credentialId, 'Certification credential ID'),
        verificationUrl: url(x.verificationUrl, 'Certification verification URL'),
        ...(x.imageAssetId !== undefined
          ? { imageAssetId: validateCvAssetId(x.imageAssetId) }
          : {}),
      };
    },
  );
  const languages = list(input.languages, 'Languages').map((raw) => {
    const x = record(raw, 'Language');
    return {
      id: id(x.id, 'Language ID'),
      name: text(x.name, 'Language name', true),
      proficiency: text(x.proficiency, 'Language proficiency'),
    };
  });
  const skillGroups = list(input.skillGroups, 'Skill groups').map((raw): CvSkillGroup => {
    const x = record(raw, 'Skill group');
    return {
      id: id(x.id, 'Skill group ID'),
      category: text(x.category, 'Skill category', true),
      skills: strings(x.skills, 'Skills'),
    };
  });
  const projection: CvLocaleProjection = {
    schemaVersion: 2,
    locale,
    name: text(input.name, 'Name', true),
    role: text(input.role, 'Role', true),
    headline: text(input.headline ?? '', 'Headline') || undefined,
    headerLines: strings(input.headerLines, 'Header lines'),
    contacts,
    about: strings(input.about, 'About'),
    experience,
    projects,
    education,
    certifications,
    languages,
    topSkills: strings(input.topSkills, 'Top skills'),
    skillGroups,
  };
  return projection;
}
function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/(\*|_|`|\[|\])/g, '\\$1')
    .replace(/\r?\n/g, ' ');
}
function linesOfStrings(values: string[]): string[] {
  return values.map((value) => `- ${escapeText(value)}`);
}
function fmtDate(start: string, end: string): string {
  return start ? `${escapeText(start)}${end ? ` – ${escapeText(end)}` : ''}` : '';
}
function roleHeading(role: CvExperienceRole): string {
  return `${escapeText(role.title)}${fmtDate(role.start, role.end) ? ` · ${fmtDate(role.start, role.end)}` : ''}`;
}
function labels(locale: Locale) {
  if (locale === 'ru') {
    return {
      contact: 'Контакты',
      about: 'О себе',
      experience: 'Опыт',
      earlier: 'Ранний опыт',
      projects: 'Избранные проекты',
      education: 'Образование',
      certifications: 'Обучение и сертификаты',
      languages: 'Языки',
      skills: 'Навыки',
      headline: 'Заголовок LinkedIn',
      technologies: 'Технологии',
      website: 'Сайт',
      no: '№',
      verify: 'Проверить сертификат',
      topSkills: 'Ключевые навыки',
    };
  }
  if (locale === 'es') {
    return {
      contact: 'Contacto',
      about: 'Sobre mí',
      experience: 'Experiencia profesional',
      earlier: 'Experiencia anterior',
      projects: 'Proyectos destacados',
      education: 'Formación académica',
      certifications: 'Formación y certificaciones',
      languages: 'Idiomas',
      skills: 'Competencias',
      headline: 'Titular de LinkedIn',
      technologies: 'Tecnologías',
      website: 'Sitio web',
      no: 'N.º',
      verify: 'Verificar certificado',
      topSkills: 'Competencias principales',
    };
  }
  return {
    contact: 'Contact',
    about: 'About',
    experience: 'Experience',
    earlier: 'Earlier Experience',
    projects: 'Selected Projects',
    education: 'Education',
    certifications: 'Licenses & certifications',
    languages: 'Languages',
    skills: 'Skills',
    headline: 'LinkedIn Headline',
    technologies: 'Technologies',
    website: 'Website',
    no: 'No.',
    verify: 'Verify certificate',
    topSkills: 'Top skills',
  };
}
interface MarkdownOptions {
  earlierExperience?: EarlierExperience[];
  includeMedia?: boolean;
}
function serialize(projection: CvLocaleProjection, options: MarkdownOptions): string {
  const l = labels(projection.locale);
  const out = [`# ${escapeText(projection.name)}`, `**${escapeText(projection.role)}**`];
  if (projection.headline) {
    out.push('', `**${l.headline}:** ${escapeText(projection.headline)}`);
  }
  out.push(...projection.headerLines.map(escapeText));
  out.push(
    '',
    `## ${l.contact}`,
    ...projection.contacts.map(
      (item) =>
        `- ${escapeText(item.label)}: ${item.url && /^https?:/.test(item.url) && item.url !== item.value ? `[${escapeText(item.value)}](${item.url})` : escapeText(item.value)}`,
    ),
  );
  out.push('', `## ${l.about}`);
  for (const paragraph of projection.about) {
    out.push('', escapeText(paragraph));
  }
  out.push('', `## ${l.experience}`);
  for (const job of projection.experience) {
    out.push('', `### ${escapeText(job.company)}${job.title ? ` — ${escapeText(job.title)}` : ''}`);
    const meta = [job.employmentType, fmtDate(job.start, job.end), job.location, job.domain]
      .filter(Boolean)
      .join(' · ');
    if (meta) {
      out.push('', escapeText(meta));
    }
    const [onlyRole] = job.roles;
    const oneRoleIsBase =
      job.roles.length === 1 &&
      onlyRole !== undefined &&
      onlyRole.title === job.title &&
      onlyRole.start === job.start &&
      onlyRole.end === job.end;
    for (const role of job.roles) {
      if (!oneRoleIsBase) {
        out.push('', `#### ${roleHeading(role)}`);
      }
      if (role.description) {
        out.push('', escapeText(role.description));
      }
      if (role.achievements.length) {
        out.push(...linesOfStrings(role.achievements));
      }
    }
    if (job.description) {
      out.push('', escapeText(job.description));
    }
    if (job.technologies.length) {
      out.push('', `${l.technologies}: ${job.technologies.map(escapeText).join(', ')}`);
    }
  }
  if (options.earlierExperience?.length) {
    out.push(
      '',
      `## ${l.earlier}`,
      '',
      ...options.earlierExperience.map(
        (job) => `- ${escapeText(job.company)} (${fmtDate(job.start, job.end)})`,
      ),
    );
  }
  out.push('', `## ${l.projects}`);
  for (const project of projection.projects) {
    out.push(
      '',
      `### ${escapeText(project.title)}${project.tagline ? ` — ${escapeText(project.tagline)}` : ''}`,
    );
    if (project.description) {
      out.push('', escapeText(project.description));
    }
    if (project.technologies.length) {
      out.push('', `${l.technologies}: ${project.technologies.map(escapeText).join(', ')}`);
    }
    for (const link of project.links) {
      out.push('', `${l.website}: [${escapeText(link.label)}](${link.url})`);
    }
  }
  out.push('', `## ${l.education}`);
  for (const item of projection.education) {
    out.push(
      '',
      `- ${[item.institution, item.program, item.details, fmtDate(item.start, item.end)].filter(Boolean).map(escapeText).join(' · ')}`,
    );
  }
  out.push('', `## ${l.certifications}`);
  for (const item of projection.certifications) {
    const fields = [
      item.name,
      item.provider,
      item.workload,
      item.issued,
      item.credentialId ? `${l.no} ${item.credentialId}` : '',
    ]
      .filter(Boolean)
      .map(escapeText);
    if (item.verificationUrl) {
      fields.push(`[${l.verify}](${item.verificationUrl})`);
    }
    out.push(`- ${fields.join(' · ')}`);
  }
  out.push(
    '',
    `## ${l.languages}`,
    ...projection.languages.map(
      (item) =>
        `- ${escapeText(item.name)}${item.proficiency ? ` — ${escapeText(item.proficiency)}` : ''}`,
    ),
  );
  out.push('', `## ${l.skills}`);
  if (projection.topSkills.length) {
    out.push(`${l.topSkills}: ${projection.topSkills.map(escapeText).join(' · ')}`);
  }
  out.push(
    ...projection.skillGroups.map(
      (group) => `- ${escapeText(group.category)}: ${group.skills.map(escapeText).join(', ')}`,
    ),
  );
  if (options.includeMedia !== false) {
    out.push('', serializeExperienceMedia(projection.experience));
    out.push(
      '',
      `<!-- cv-certificate-media: ${Buffer.from(JSON.stringify(projection.certifications.map((item) => item.imageAssetId ?? ''))).toString('base64')} -->`,
    );
  }
  const markdown = `${out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()}\n`;
  if (Buffer.byteLength(markdown, 'utf8') > MAX_SOURCE_BYTES) {
    throw new Error('CV content exceeds the 1 MiB limit.');
  }
  return markdown;
}
/** Validate the semantic editor payload and render its canonical Markdown source. */
export function cvProjectionToMarkdown(
  localeValue: unknown,
  projectionValue: unknown,
  options: MarkdownOptions = {},
): { locale: Locale; projection: CvLocaleProjection; markdown: string } {
  if (!isLocale(localeValue)) {
    throw new Error('Unsupported CV locale.');
  }
  const projection = validateProjection(localeValue, projectionValue);
  return { locale: localeValue, projection, markdown: serialize(projection, options) };
}
