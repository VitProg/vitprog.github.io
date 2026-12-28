import { readExperienceMedia, validateCvAssetId } from './cv-media';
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
import { validateProjection } from './cv-validation';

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
function parseExperience(section: Section, mode: 'current' | 'legacy' = 'current'): CvExperience[] {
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
  // Only the migration needs to reproduce the old importer's shared list.
  const legacyId = mode === 'legacy' ? companies.at(-1)?.id : undefined;
  for (const company of companies) {
    const achievements = looseAchievements.get(legacyId ?? company.id) ?? [];
    if (!company.roles.length) {
      company.roles.push({
        id: `${company.id}-role-1`,
        title: company.title,
        start: company.start,
        end: company.end,
        description: company.description,
        achievements,
      });
      company.description = '';
    } else if (achievements.length) {
      const lastRole = company.roles.at(-1);
      lastRole?.achievements.push(...achievements);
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
export function parseLocaleMarkdown(locale: Locale, source: string): CvLocaleProjection {
  const certificates = source.match(/<!-- cv-certificate-media: ([A-Za-z0-9+/=]+) -->/);
  source = source.replace(/<!-- cv-certificate-media: [A-Za-z0-9+/=]+ -->/g, '');
  const media = source.match(/<!-- cv-experience-media: ([A-Za-z0-9+/=]+) -->/);
  source = source.replace(/<!-- cv-experience-media: [A-Za-z0-9+/=]+ -->/g, '');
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
  if (media?.[1]) {
    readExperienceMedia(projection.experience, media[1]);
  }
  if (certificates?.[1]) {
    const images = JSON.parse(Buffer.from(certificates[1], 'base64').toString('utf8'));
    if (!Array.isArray(images) || images.length !== projection.certifications.length) {
      throw new Error('Certificate media does not match the document.');
    }
    images.forEach((value, i) => {
      projection.certifications[i]!.imageAssetId = validateCvAssetId(value);
    });
  }
  validateProjection(projection);
  return projection;
}

export function parseExperienceForMigration(source: string) {
  const section = requireSection(parseNodes(source).sections, 'experience');
  return {
    corrected: parseExperience(section),
    legacy: parseExperience(section, 'legacy'),
  };
}
