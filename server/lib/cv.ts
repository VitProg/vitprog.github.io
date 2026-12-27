import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type {
  CvCertification,
  CvContact,
  CvDocument,
  CvEducation,
  CvExperience,
  CvExperienceRole,
  CvLocaleProjection,
  CvProject,
  CvSkillGroup,
  Locale,
} from '../../app/types/content';
import { getDb, initDatabase } from './db';

export type { CvDocument, CvLocaleProjection, Locale } from '../../app/types/content';

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'ru' || value === 'es';
}
const locales: Locale[] = ['en', 'ru', 'es'];
type LocalizedCv = Omit<CvLocaleProjection, 'locale' | 'schemaVersion'>;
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
type Node =
  | { kind: 'heading'; level: 2 | 3 | 4; text: string }
  | { kind: 'paragraph'; text: string; links: Array<{ label: string; url: string }> }
  | { kind: 'list'; items: string[]; itemLinks: Array<Array<{ label: string; url: string }>> };
type Section = { id: string; title: string; nodes: Node[] };

const headingIds: Record<string, string> = {
  contact: 'contact',
  contactos: 'contact',
  контакты: 'contact',
  contacto: 'contact',
  about: 'about',
  'sobre mí': 'about',
  'о себе': 'about',
  experience: 'experience',
  'experiencia profesional': 'experience',
  опыт: 'experience',
  'selected projects': 'projects',
  'proyectos destacados': 'projects',
  'избранные проекты': 'projects',
  education: 'education',
  'formación académica': 'education',
  образование: 'education',
  'licenses & certifications': 'certifications',
  'formación y certificaciones': 'certifications',
  'обучение и сертификаты': 'certifications',
  languages: 'languages',
  idiomas: 'languages',
  языки: 'languages',
  skills: 'skills',
  competencias: 'skills',
  навыки: 'skills',
};
function norm(value: string): string {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
function clean(value: string): string {
  return value
    .replace(/\\([\\`*_{}[]()#+.!-])/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '$1')
    .replace(/(?<!_)_([^_]+)_(?!_)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}
function linksIn(value: string): Array<{ label: string; url: string }> {
  const result = [...value.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)].flatMap((match) => {
    const label = match[1];
    const url = match[2];
    return label && url ? [{ label: clean(label), url }] : [];
  });
  for (const url of value.match(/https?:\/\/[^\s)]+/g) ?? []) {
    if (!result.some((item) => item.url === url)) {
      result.push({ label: url.replace(/^https?:\/\//, '').replace(/\/$/, ''), url });
    }
  }
  return result;
}
function parseNodes(source: string): {
  name: string;
  role: string;
  headline?: string;
  headerLines: string[];
  sections: Section[];
} {
  if (Buffer.byteLength(source, 'utf8') > 1024 * 1024) {
    throw new Error('CV Markdown exceeds the 1 MiB upload limit.');
  }
  if (/<\/?[a-z][^>]*>/i.test(source)) {
    throw new Error('Raw HTML is not accepted. Use Markdown text and links.');
  }
  const lines = source
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const titleIndex = lines.findIndex((line) => /^#\s+/.test(line));
  if (titleIndex < 0) {
    throw new Error('CV must start with a level-one heading.');
  }
  const titleLine = lines[titleIndex];
  if (titleLine === undefined) {
    throw new Error('CV title could not be read.');
  }
  const name = clean(titleLine.replace(/^#\s+/, '').replace(/\s+[—–-]\s+CV$/i, ''));
  const firstSection = lines.findIndex((line, i) => i > titleIndex && /^##\s+/.test(line));
  if (firstSection < 0) {
    throw new Error('CV must contain named sections.');
  }
  let role = '';
  let headline: string | undefined;
  const headerLines: string[] = [];
  for (const raw of lines.slice(titleIndex + 1, firstSection)) {
    const line = raw.trim();
    if (!line) {
      continue;
    }
    const bold = line.match(/^\*\*(.+?)\*\*$/);
    const text = clean(line);
    const headlineMatch = text.match(
      /^(?:LinkedIn Headline|Заголовок LinkedIn|Titular de LinkedIn):\s*(.+)$/i,
    );
    const boldRole = bold?.[1];
    const headlineText = headlineMatch?.[1];
    if (boldRole && !role) {
      role = clean(boldRole);
    } else if (headlineText) {
      headline = headlineText.trim();
    } else {
      headerLines.push(text);
    }
  }
  if (!name || !role) {
    throw new Error('CV header is missing a name or role.');
  }
  const sections: Section[] = [];
  let current: Section | undefined;
  let index = firstSection;
  while (index < lines.length) {
    const line = lines[index];
    if (line === undefined) {
      break;
    }
    const trimmed = line.trim();
    const heading = trimmed.match(/^(#{2,4})\s+(.+)$/);
    const headingHashes = heading?.[1];
    const headingText = heading?.[2];
    if (headingHashes && headingText && headingHashes.length === 2) {
      const title = clean(headingText);
      const id = headingIds[norm(title)] ?? '';
      if (!id) {
        throw new Error(`Unsupported CV section: ${title}`);
      }
      if (sections.some((section) => section.id === id)) {
        throw new Error(`Duplicate CV section: ${title}`);
      }
      current = { id, title, nodes: [] };
      sections.push(current);
      index += 1;
      continue;
    }
    if (!current) {
      index += 1;
      continue;
    }
    if (headingHashes && headingText) {
      current.nodes.push({
        kind: 'heading',
        level: headingHashes.length as 3 | 4,
        text: clean(headingText),
      });
      index += 1;
      continue;
    }
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      const itemLinks: Array<Array<{ label: string; url: string }>> = [];
      while (index < lines.length) {
        const listLine = lines[index];
        if (listLine === undefined || !/^\s*[-*+]\s+/.test(listLine)) {
          break;
        }
        const rawItem = listLine.replace(/^\s*[-*+]\s+/, '');
        items.push(clean(rawItem));
        itemLinks.push(linksIn(rawItem));
        index += 1;
      }
      current.nodes.push({ kind: 'list', items, itemLinks });
      continue;
    }
    if (!trimmed) {
      index += 1;
      continue;
    }
    const paragraph = [trimmed];
    index += 1;
    while (index < lines.length) {
      const nextLine = lines[index];
      if (nextLine === undefined) {
        break;
      }
      const next = nextLine.trim();
      if (!next || /^(#{2,4})\s+/.test(next) || /^[-*+]\s+/.test(next)) {
        break;
      }
      paragraph.push(next);
      index += 1;
    }
    const raw = paragraph.join(' ');
    current.nodes.push({ kind: 'paragraph', text: clean(raw), links: linksIn(raw) });
  }
  return { name, role, headline, headerLines, sections };
}
function requireSection(sections: Section[], id: string): Section {
  const section = sections.find((item) => item.id === id);
  if (!section) {
    throw new Error(`CV is missing the ${id} section.`);
  }
  return section;
}
function textParts(value: string): string[] {
  return value
    .split(/\s+[·•]\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}
function dateRange(value: string): [string, string] {
  const match = value.match(/^(.+?)\s*[–—-]\s*(.+)$/);
  const start = match?.[1];
  const end = match?.[2];
  return start && end ? [start.trim(), end.trim()] : [value.trim(), ''];
}
function splitCompanyHeading(value: string): [string, string] {
  const i = value.lastIndexOf(' — ');
  return i < 0 ? [value.trim(), ''] : [value.slice(0, i).trim(), value.slice(i + 3).trim()];
}
function parseMeta(
  value: string,
): Pick<CvExperience, 'employmentType' | 'start' | 'end' | 'location' | 'domain'> {
  const parts = textParts(value);
  const dateIndex = parts.findIndex((part) => /(?:19|20)\d{2}/.test(part));
  const datePart = dateIndex >= 0 ? parts[dateIndex] : undefined;
  const [start, end] = datePart ? dateRange(datePart) : ['', ''];
  const location =
    dateIndex > 1
      ? parts.slice(1, dateIndex).join(' · ')
      : dateIndex === 1
        ? (parts[2] ?? '')
        : (parts[1] ?? '');
  const domain =
    dateIndex >= 0 ? parts.slice(dateIndex + 2).join(' · ') : parts.slice(2).join(' · ');
  return { employmentType: parts[0] ?? '', start, end, location, domain };
}
function parseRoleHeading(value: string, id: string): CvExperienceRole {
  const i = value.lastIndexOf(' · ');
  const before = i >= 0 ? value.slice(0, i).trim() : value;
  const [start, end] = i >= 0 ? dateRange(value.slice(i + 3)) : ['', ''];
  return {
    id,
    title: before,
    start: start ?? '',
    end: end ?? '',
    description: '',
    achievements: [],
  };
}
function parseExperience(section: Section): CvExperience[] {
  const companies: CvExperience[] = [];
  let current: CvExperience | undefined;
  let activeRole: CvExperienceRole | undefined;
  const looseAchievements = new Map<string, string[]>();
  const addLooseDescription = (text: string) => {
    if (!current) {
      return;
    }
    current.description = [current.description, text].filter(Boolean).join('\n\n');
  };
  for (const node of section.nodes) {
    if (node.kind === 'heading' && node.level === 3) {
      const [company, title] = splitCompanyHeading(node.text);
      const id = `experience-${companies.length + 1}`;
      current = {
        id,
        company,
        title,
        employmentType: '',
        start: '',
        end: '',
        location: '',
        domain: '',
        description: '',
        roles: [],
        technologies: [],
      };
      companies.push(current);
      activeRole = undefined;
      looseAchievements.set(id, []);
      continue;
    }
    if (node.kind === 'heading' && node.level === 4 && current) {
      activeRole = parseRoleHeading(node.text, `${current.id}-role-${current.roles.length + 1}`);
      current.roles.push(activeRole);
      continue;
    }
    if (!current) {
      continue;
    }
    if (node.kind === 'paragraph') {
      if (
        /^(?:technologies|tecnologías|технологии|ai tools|herramientas de ia|ии-инструменты):/i.test(
          node.text,
        )
      ) {
        current.technologies.push(
          ...node.text
            .slice(node.text.indexOf(':') + 1)
            .split(/,\s*/)
            .filter(Boolean),
        );
        continue;
      }
      if (!current.employmentType && /(?:19|20)\d{2}/.test(node.text) && !activeRole) {
        Object.assign(current, parseMeta(node.text));
        continue;
      }
      if (/^across both roles|^в обеих ролях|^en ambos puestos/i.test(node.text)) {
        addLooseDescription(node.text);
        activeRole = undefined;
        continue;
      }
      if (activeRole) {
        activeRole.description = [activeRole.description, node.text].filter(Boolean).join('\n\n');
      } else {
        addLooseDescription(node.text);
      }
    } else if (node.kind === 'list') {
      if (activeRole) {
        activeRole.achievements.push(...node.items);
      } else {
        looseAchievements.get(current.id)?.push(...node.items);
      }
    }
  }
  for (const company of companies) {
    if (!company.roles.length) {
      company.roles.push({
        id: `${company.id}-role-1`,
        title: company.title,
        start: company.start,
        end: company.end,
        description: company.description,
        achievements: looseAchievements.get(company.id) ?? [],
      });
      company.description = '';
    } else if (looseAchievements.get(company.id)?.length) {
      const lastRole = company.roles.at(-1);
      lastRole?.achievements.push(...(looseAchievements.get(company.id) ?? []));
    }
    const [onlyRole] = company.roles;
    if (company.roles.length === 1 && company.title && onlyRole && !onlyRole.title) {
      onlyRole.title = company.title;
    }
  }
  if (!companies.length) {
    throw new Error('Experience must contain at least one company.');
  }
  return companies;
}
function parseContacts(section: Section): CvContact[] {
  const values = section.nodes.flatMap((node) =>
    node.kind === 'list'
      ? node.items.map((text, i) => ({ text, links: node.itemLinks[i] ?? [] }))
      : node.kind === 'paragraph'
        ? [{ text: node.text, links: node.links }]
        : [],
  );
  return values.map(({ text: value, links }, i) => {
    const splitAt = value.indexOf(':');
    const label = splitAt > 0 ? value.slice(0, splitAt).trim() : `Contact ${i + 1}`;
    const contactValue = splitAt > 0 ? value.slice(splitAt + 1).trim() : value;
    const url =
      links[0]?.url ??
      (contactValue.startsWith('http')
        ? contactValue
        : /^(email|почта|correo electrónico)$/i.test(label)
          ? `mailto:${contactValue}`
          : undefined);
    return { id: `contact-${i + 1}`, label, value: contactValue, ...(url ? { url } : {}) };
  });
}
function parseProjects(section: Section): CvProject[] {
  const result: CvProject[] = [];
  let current: CvProject | undefined;
  for (const node of section.nodes) {
    if (node.kind === 'heading' && node.level === 3) {
      const [title, tagline] = splitCompanyHeading(node.text);
      current = {
        id: `project-${result.length + 1}`,
        title,
        tagline,
        description: '',
        technologies: [],
        links: [],
      };
      result.push(current);
      continue;
    }
    if (!current) {
      continue;
    }
    if (node.kind === 'paragraph') {
      if (/^(?:technologies|tecnologías|технологии):/i.test(node.text)) {
        current.technologies.push(
          ...node.text
            .slice(node.text.indexOf(':') + 1)
            .split(/,\s*/)
            .filter(Boolean),
        );
      } else if (/^(?:website|web|sitio web|сайт|products|продукты):/i.test(node.text)) {
        current.links.push(...node.links);
      } else {
        current.description = [current.description, node.text].filter(Boolean).join('\n\n');
        current.links.push(...node.links);
      }
    } else if (node.kind === 'list') {
      current.description = [current.description, ...node.items].filter(Boolean).join('\n\n');
    }
  }
  return result;
}
function parseEducation(section: Section): CvEducation[] {
  const values = section.nodes.flatMap((node) =>
    node.kind === 'list' ? node.items : node.kind === 'paragraph' ? [node.text] : [],
  );
  return values.map((value, i) => {
    const parts = textParts(value);
    const last = parts.at(-1) ?? '';
    const [start, end] = /(?:19|20)\d{2}/.test(last) ? dateRange(last) : ['', ''];
    return {
      id: `education-${i + 1}`,
      institution: parts[0] ?? '',
      program: parts[1] ?? '',
      start,
      end,
      details: parts.slice(2, /(?:19|20)\d{2}/.test(last) ? -1 : undefined).join(' · '),
    };
  });
}
function parseCertifications(section: Section): CvCertification[] {
  const values = section.nodes.flatMap((node) =>
    node.kind === 'list'
      ? node.items.map((text, i) => ({ text, links: node.itemLinks[i] ?? [] }))
      : node.kind === 'paragraph'
        ? [{ text: node.text, links: node.links }]
        : [],
  );
  return values.map(({ text: value, links }, i) => {
    const parts = textParts(value);
    const name = parts[0] ?? '';
    const provider = parts[1] ?? '';
    const workload = parts.find((p) => /^\d+\s*(?:hours?|horas?|час(?:а|ов)?)/i.test(p)) ?? '';
    const issued =
      parts.find((p) =>
        /^(?:issued|emitid[oa]|expedición|finalizado|выдан|окончен|дата выдачи)/i.test(p),
      ) ?? '';
    const credentialId =
      parts
        .find((p) =>
          /^(?:no\.?|n\.º|№|credential id|id de credencial|id сертификата|идентификатор)/i.test(p),
        )
        ?.replace(
          /^(?:no\.?|n\.º|№|credential id|id de credencial|id сертификата|идентификатор)\s*/i,
          '',
        ) ?? '';
    const link = links.find((item) => /verify|verific|провер/i.test(item.label));
    return {
      id: `certification-${i + 1}`,
      name,
      provider,
      workload,
      issued,
      credentialId,
      verificationUrl: link?.url ?? '',
    };
  });
}
function parseLanguages(section: Section) {
  const values = section.nodes.flatMap((node) =>
    node.kind === 'list' ? node.items : node.kind === 'paragraph' ? [node.text] : [],
  );
  return values.map((value, i) => {
    const splitAt = value.indexOf(' — ');
    return {
      id: `language-${i + 1}`,
      name: splitAt >= 0 ? value.slice(0, splitAt) : value,
      proficiency: splitAt >= 0 ? value.slice(splitAt + 3) : '',
    };
  });
}
function parseSkills(section: Section): { topSkills: string[]; skillGroups: CvSkillGroup[] } {
  let topSkills: string[] = [];
  const skillGroups: CvSkillGroup[] = [];
  for (const node of section.nodes) {
    const value =
      node.kind === 'list' ? node.items.join('\n') : node.kind === 'paragraph' ? node.text : '';
    if (!value) {
      continue;
    }
    if (/^(?:Top skills|Competencias principales|Ключевые навыки):/i.test(value)) {
      topSkills = value
        .slice(value.indexOf(':') + 1)
        .split(/\s*·\s*/)
        .filter(Boolean);
      continue;
    }
    for (const line of value.split('\n')) {
      const i = line.indexOf(':');
      if (i < 1) {
        continue;
      }
      skillGroups.push({
        id: `skill-group-${skillGroups.length + 1}`,
        category: line.slice(0, i).trim(),
        skills: line
          .slice(i + 1)
          .split(/,\s*/)
          .filter(Boolean),
      });
    }
  }
  return { topSkills, skillGroups };
}
function parseLocaleMarkdown(locale: Locale, source: string): CvLocaleProjection {
  const parsed = parseNodes(source);
  const sections = parsed.sections;
  const education = parseEducation(requireSection(sections, 'education'));
  const certNodes = sections.find((item) => item.id === 'certifications');
  const skills = parseSkills(requireSection(sections, 'skills'));
  const projection: CvLocaleProjection = {
    schemaVersion: 2,
    locale,
    name: parsed.name,
    role: parsed.role,
    headline: parsed.headline,
    headerLines: parsed.headerLines,
    contacts: parseContacts(requireSection(sections, 'contact')),
    about: requireSection(sections, 'about')
      .nodes.filter(
        (node): node is Extract<Node, { kind: 'paragraph' }> => node.kind === 'paragraph',
      )
      .map((node) => node.text),
    experience: parseExperience(requireSection(sections, 'experience')),
    projects: parseProjects(requireSection(sections, 'projects')),
    education,
    certifications: certNodes ? parseCertifications(certNodes) : [],
    languages: parseLanguages(requireSection(sections, 'languages')),
    topSkills: skills.topSkills,
    skillGroups: skills.skillGroups,
  };
  validateProjection(projection);
  return projection;
}
function validateProjection(value: unknown): asserts value is CvLocaleProjection {
  if (!value || typeof value !== 'object') {
    throw new Error('CV content must be an object.');
  }
  const cv = value as CvLocaleProjection;
  if (cv.schemaVersion !== 2 || !isLocale(cv.locale)) {
    throw new Error('Unsupported CV schema or language.');
  }
  const arrayFields: Array<keyof CvLocaleProjection> = [
    'headerLines',
    'contacts',
    'about',
    'experience',
    'projects',
    'education',
    'certifications',
    'languages',
    'topSkills',
    'skillGroups',
  ];
  for (const key of arrayFields) {
    if (!Array.isArray(cv[key])) {
      throw new Error(`CV ${key} must be a list.`);
    }
  }
  if (!cv.name.trim() || !cv.role.trim()) {
    throw new Error('CV name and role are required.');
  }
  const checkText = (item: unknown, path: string, required = false): void => {
    if (
      typeof item !== 'string' ||
      (required && !item.trim()) ||
      item.length > 20_000 ||
      /<\/?[a-z][^>]*>/i.test(item)
    ) {
      throw new Error(`${path} is invalid.`);
    }
  };
  const checkArray = (items: unknown[], path: string) => {
    if (items.length > 500) {
      throw new Error(`${path} has too many entries.`);
    }
    items.forEach((item, i) => checkText(item, `${path} ${i + 1}`));
  };
  checkText(cv.name, 'Name', true);
  checkText(cv.role, 'Role', true);
  checkText(cv.headline ?? '', 'Headline');
  checkArray(cv.headerLines, 'Header line');
  checkArray(cv.about, 'About paragraph');
  checkArray(cv.topSkills, 'Top skill');
  for (const [i, contact] of cv.contacts.entries()) {
    checkText(contact.label, `Contact ${i + 1} label`, true);
    checkText(contact.value, `Contact ${i + 1} value`, true);
  }
  for (const [i, job] of cv.experience.entries()) {
    checkText(job.company, `Experience ${i + 1} company`, true);
    checkText(job.description, `Experience ${i + 1} description`);
    for (const [j, r] of job.roles.entries()) {
      checkText(r.title, `Experience ${i + 1} role ${j + 1}`, true);
      checkText(r.description, `Role ${j + 1} description`);
      checkArray(r.achievements, `Role ${j + 1} achievement`);
    }
  }
  for (const [i, project] of cv.projects.entries()) {
    checkText(project.title, `Project ${i + 1} title`, true);
    checkText(project.description, `Project ${i + 1} description`);
  }
}
function shape(cv: CvLocaleProjection): string {
  const ids = (items: Array<{ id: string }>) => items.map((item) => item.id);
  return JSON.stringify({
    contacts: ids(cv.contacts),
    about: cv.about.length,
    experience: cv.experience.map((x) => [
      x.id,
      ids(x.roles),
      x.roles.map((r) => r.achievements.length),
      x.technologies.length,
    ]),
    projects: cv.projects.map((x) => [x.id, x.technologies.length, x.links.length]),
    education: ids(cv.education),
    certifications: ids(cv.certifications),
    languages: ids(cv.languages),
    topSkills: cv.topSkills.length,
    skillGroups: cv.skillGroups.map((x) => [x.id, x.skills.length]),
  });
}
function assertSameStructure(items: CvLocaleProjection[]): void {
  if (new Set(items.map(shape)).size !== 1) {
    throw new Error(
      'CV entities or list sizes differ between EN, RU and ES. Import all three locales together when changing structure.',
    );
  }
}
function localized(cv: CvLocaleProjection): LocalizedCv {
  const { locale: _locale, schemaVersion: _version, ...content } = cv;
  return content;
}
function merge(projections: Record<Locale, CvLocaleProjection>): CvDocument {
  assertSameStructure(locales.map((locale) => projections[locale]));
  return {
    schemaVersion: 2,
    locales: {
      en: localized(projections.en),
      ru: localized(projections.ru),
      es: localized(projections.es),
    },
  };
}
function project(document: CvDocument, locale: Locale): CvLocaleProjection {
  return { schemaVersion: 2, locale, ...document.locales[locale] };
}
function seedDirectory(): string {
  if (process.env.CV_SEED_DIR) {
    return resolve(process.env.CV_SEED_DIR);
  }
  const candidates = [
    resolve(process.cwd(), 'cv'),
    resolve(process.cwd(), '../cv'),
    resolve(process.cwd(), '../../cv'),
  ];
  const found = candidates.find((candidate) => existsSync(resolve(candidate, 'V4_EN.md')));
  if (!found) {
    throw new Error(
      'CV seed files are missing. Set CV_SEED_DIR to the directory containing V4_EN.md, V4_RU.md, and V4_ES.md.',
    );
  }
  return found;
}
function readSeeds(): {
  projections: Record<Locale, CvLocaleProjection>;
  sources: Record<Locale, string>;
} {
  const directory = seedDirectory();
  const sources = Object.fromEntries(
    locales.map((locale) => [
      locale,
      readFileSync(resolve(directory, `V4_${locale.toUpperCase()}.md`), 'utf8'),
    ]),
  ) as Record<Locale, string>;
  const projections = Object.fromEntries(
    locales.map((locale) => [locale, parseLocaleMarkdown(locale, sources[locale])]),
  ) as Record<Locale, CvLocaleProjection>;
  assertSameStructure(locales.map((locale) => projections[locale]));
  return { projections, sources };
}
function ensureSeeded(): PublishedCv {
  initDatabase();
  const db = getDb();
  const row = db
    .prepare(
      "SELECT schema_version, content_json, updated_at, revision FROM cv_documents WHERE id = 'main'",
    )
    .get() as
    | { schema_version: number; content_json: string; updated_at: string; revision: number }
    | undefined;
  if (row && row.schema_version === 2) {
    try {
      const content = JSON.parse(row.content_json) as CvDocument;
      if (content.schemaVersion === 2 && content.locales) {
        return { updatedAt: row.updated_at, revision: row.revision, content };
      }
    } catch {
      /* reseed invalid data below */
    }
  }
  const { projections, sources } = readSeeds();
  const content = merge(projections);
  const now = new Date().toISOString();
  const seed = db.transaction(() => {
    db.prepare(
      `INSERT INTO cv_documents(id, schema_version, content_json, updated_at, revision) VALUES('main', 2, ?, ?, 1)
      ON CONFLICT(id) DO UPDATE SET schema_version = 2, content_json = excluded.content_json, updated_at = excluded.updated_at, revision = cv_documents.revision + 1`,
    ).run(JSON.stringify(content), now);
    const put =
      db.prepare(`INSERT INTO cv_sources(locale, source_markdown, updated_at, revision) VALUES(?, ?, ?, 1)
      ON CONFLICT(locale) DO UPDATE SET source_markdown = excluded.source_markdown, updated_at = excluded.updated_at, revision = cv_sources.revision + 1`);
    for (const locale of locales) {
      put.run(locale, sources[locale], now);
    }
  });
  seed();
  const seeded = db
    .prepare("SELECT updated_at, revision FROM cv_documents WHERE id = 'main'")
    .get() as { updated_at: string; revision: number };
  return { updatedAt: seeded.updated_at, revision: seeded.revision, content };
}
export function getCvDocument(): PublishedCv {
  return ensureSeeded();
}
export function getPublishedCv(locale: Locale): CvLocaleProjection {
  if (!isLocale(locale)) {
    throw new Error('Unsupported CV locale.');
  }
  return project(ensureSeeded().content, locale);
}
function compare(next: CvLocaleProjection, previous: CvLocaleProjection): ImportPreview {
  const structureChanged = shape(next) !== shape(previous);
  if (structureChanged) {
    return {
      ok: false,
      errors: [
        'This import changes the CV entity structure. Import EN, RU and ES together to add, remove, reorder or rename entities.',
      ],
      structureChanged,
      projection: next,
    };
  }
  const keys = Object.keys(next) as Array<keyof CvLocaleProjection>;
  const changedBlockCount = keys.filter(
    (key) => JSON.stringify(next[key]) !== JSON.stringify(previous[key]),
  ).length;
  return { ok: true, errors: [], structureChanged: false, projection: next, changedBlockCount };
}
export function previewCvImport(locale: Locale, markdown: string): ImportPreview {
  try {
    if (!isLocale(locale)) {
      throw new Error('Unsupported CV locale.');
    }
    const projection = parseLocaleMarkdown(locale, markdown);
    return compare(projection, project(ensureSeeded().content, locale));
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : 'Could not parse CV Markdown.'],
      structureChanged: false,
    };
  }
}
export function previewCvEditorProjection(
  locale: Locale,
  projection: CvLocaleProjection,
): ImportPreview {
  try {
    if (!isLocale(locale) || projection.locale !== locale) {
      throw new Error('Unsupported CV locale.');
    }
    validateProjection(projection);
    return compare(projection, project(ensureSeeded().content, locale));
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : 'Could not validate these CV changes.'],
      structureChanged: false,
    };
  }
}
function recordRevision(
  actorEmail: string | null,
  current: PublishedCv,
  sourceMarkdownSnapshot: string,
): void {
  getDb()
    .prepare(
      `INSERT INTO content_revisions(id, entity_type, entity_id, content_json, source_markdown, created_at, actor_email) VALUES (?, 'cv', 'main', ?, ?, ?, ?)`,
    )
    .run(
      randomUUID(),
      JSON.stringify(current.content),
      sourceMarkdownSnapshot,
      new Date().toISOString(),
      actorEmail,
    );
}
function sourceSnapshot(): string {
  const rows = getDb()
    .prepare('SELECT locale, source_markdown FROM cv_sources ORDER BY locale')
    .all() as Array<{ locale: Locale; source_markdown: string }>;
  return JSON.stringify(Object.fromEntries(rows.map((row) => [row.locale, row.source_markdown])));
}
function saveProjections(
  projections: Record<Locale, CvLocaleProjection>,
  sources: Partial<Record<Locale, string>>,
  actorEmail: string,
): PublishedCv {
  const content = merge(projections);
  const db = getDb();
  const save = db.transaction(() => {
    const current = ensureSeeded();
    const timestamp = new Date().toISOString();
    recordRevision(actorEmail, current, sourceSnapshot());
    db.prepare(
      "UPDATE cv_documents SET schema_version = 2, content_json = ?, updated_at = ?, revision = revision + 1 WHERE id = 'main'",
    ).run(JSON.stringify(content), timestamp);
    const put = db.prepare(
      `INSERT INTO cv_sources(locale, source_markdown, updated_at, revision) VALUES (?, ?, ?, 1) ON CONFLICT(locale) DO UPDATE SET source_markdown = excluded.source_markdown, updated_at = excluded.updated_at, revision = cv_sources.revision + 1`,
    );
    for (const locale of locales) {
      if (sources[locale] !== undefined) {
        put.run(locale, sources[locale], timestamp);
      }
    }
    const row = db.prepare("SELECT revision FROM cv_documents WHERE id = 'main'").get() as {
      revision: number;
    };
    return { updatedAt: timestamp, revision: row.revision, content };
  });
  return save.immediate();
}
export function publishCvImport(locale: Locale, markdown: string, actorEmail: string): PublishedCv {
  const preview = previewCvImport(locale, markdown);
  if (!preview.ok || !preview.projection) {
    throw new Error(preview.errors.join(' '));
  }
  const current = ensureSeeded().content;
  const projections = {
    en: project(current, 'en'),
    ru: project(current, 'ru'),
    es: project(current, 'es'),
  };
  projections[locale] = preview.projection;
  return saveProjections(projections, { [locale]: markdown }, actorEmail);
}
export function publishCvEditorProjection(
  locale: Locale,
  projection: CvLocaleProjection,
  sourceMarkdown: string,
  actorEmail: string,
): PublishedCv {
  const preview = previewCvEditorProjection(locale, projection);
  if (!preview.ok || !preview.projection) {
    throw new Error(preview.errors.join(' '));
  }
  const current = ensureSeeded().content;
  const projections = {
    en: project(current, 'en'),
    ru: project(current, 'ru'),
    es: project(current, 'es'),
  };
  projections[locale] = projection;
  return saveProjections(projections, { [locale]: sourceMarkdown }, actorEmail);
}
export function previewCvBatchImport(sources: Partial<Record<Locale, string>>): ImportPreview {
  try {
    if (!locales.every((locale) => typeof sources[locale] === 'string')) {
      throw new Error('Upload EN, RU and ES Markdown files together.');
    }
    const projections = Object.fromEntries(
      locales.map((locale) => [locale, parseLocaleMarkdown(locale, sources[locale] as string)]),
    ) as Record<Locale, CvLocaleProjection>;
    assertSameStructure(locales.map((locale) => projections[locale]));
    const current = ensureSeeded().content;
    return {
      ok: true,
      errors: [],
      structureChanged: locales.some(
        (locale) => shape(projections[locale]) !== shape(project(current, locale)),
      ),
      projection: projections.en,
      projections,
      changedBlockCount: locales.reduce(
        (sum, locale) =>
          sum + (compare(projections[locale], project(current, locale)).changedBlockCount ?? 0),
        0,
      ),
    };
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : 'Could not parse CV Markdown.'],
      structureChanged: true,
    };
  }
}
export function publishCvBatchImport(
  sources: Record<Locale, string>,
  actorEmail: string,
): PublishedCv {
  const preview = previewCvBatchImport(sources);
  if (!preview.ok || !preview.projections) {
    throw new Error(preview.errors.join(' '));
  }
  return saveProjections(preview.projections, sources, actorEmail);
}

// Repair achievements produced by the former Markdown importer. Preserve all
// other published fields and keep the previous document in revision history.
export function repairImportedCvAchievements(): void {
  const current = ensureSeeded().content;
  const rows = getDb().prepare('SELECT locale, source_markdown FROM cv_sources').all() as Array<{
    locale: Locale;
    source_markdown: string;
  }>;
  if (!locales.every((locale) => rows.some((row) => row.locale === locale))) {
    return;
  }
  const projections = {
    en: project(current, 'en'),
    ru: project(current, 'ru'),
    es: project(current, 'es'),
  };
  let changed = false;
  for (const locale of locales) {
    const source = rows.find((row) => row.locale === locale)?.source_markdown;
    if (!source) {
      continue;
    }
    let parsed: CvLocaleProjection;
    try {
      parsed = parseLocaleMarkdown(locale, source);
    } catch {
      continue;
    }
    const repeated = parsed.experience.at(-1)?.roles.at(-1)?.achievements;
    if (repeated?.length !== 1) {
      continue;
    }
    for (const company of projections[locale].experience) {
      const original = parsed.experience.find(
        (item) => item.id === company.id && item.company === company.company,
      );
      if (!original || original.roles.length !== company.roles.length) {
        continue;
      }
      for (const role of company.roles) {
        const expected = original.roles.find(
          (item) => item.id === role.id && item.title === role.title,
        );
        if (
          expected &&
          role.achievements.length === 1 &&
          role.achievements[0] === repeated[0] &&
          JSON.stringify(role.achievements) !== JSON.stringify(expected.achievements)
        ) {
          role.achievements = [...expected.achievements];
          changed = true;
        }
      }
    }
  }
  if (changed) {
    saveProjections(projections, {}, 'cv-importer-repair');
  }
}

export function replacePublishedCvLocale(
  locale: Locale,
  projection: CvLocaleProjection,
  sourceMarkdown: string,
  actorEmail: string,
): PublishedCv {
  return publishCvEditorProjection(locale, projection, sourceMarkdown, actorEmail);
}
