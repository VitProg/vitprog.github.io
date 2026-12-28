import { validateCvAssetId, validateExperienceMedia } from './cv-media';
import type { CvDocument, CvLocaleProjection, Locale } from '../../app/types/content';
import { isLocale, locales } from './content-locales';

export function validateProjection(value: unknown): asserts value is CvLocaleProjection {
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
  const checkList = (items: unknown[], path: string) => {
    if (!Array.isArray(items) || items.length > 500) {
      throw new Error(`${path} must be a list of up to 500 entries.`);
    }
  };
  const checkArray = (items: unknown[], path: string) => {
    checkList(items, path);
    items.forEach((item, i) => checkText(item, `${path} ${i + 1}`));
  };
  const checkUrl = (value: string, path: string) => {
    checkText(value, path);
    if (value && !/^(?:https?:\/\/|mailto:)/i.test(value)) {
      throw new Error(`${path} is invalid.`);
    }
  };
  checkText(cv.name, 'Name', true);
  checkText(cv.role, 'Role', true);
  if (cv.headline !== undefined) {
    checkText(cv.headline, 'Headline');
  }
  checkArray(cv.headerLines, 'Header line');
  checkArray(cv.about, 'About paragraph');
  checkArray(cv.topSkills, 'Top skill');
  for (const [i, contact] of cv.contacts.entries()) {
    checkText(contact.id, 'Contact ID', true);
    if (contact.url !== undefined) {
      checkUrl(contact.url, 'Contact URL');
    }
    checkText(contact.label, `Contact ${i + 1} label`, true);
    checkText(contact.value, `Contact ${i + 1} value`, true);
  }
  validateExperienceMedia(cv.experience);
  for (const [i, job] of cv.experience.entries()) {
    checkText(job.id, 'Experience ID', true);
    for (const key of ['title', 'employmentType', 'start', 'end', 'location', 'domain'] as const) {
      checkText(job[key], `Experience ${i + 1} ${key}`);
    }
    checkArray(job.technologies, 'Experience technologies');
    checkList(job.roles, 'Experience roles');
    checkText(job.company, `Experience ${i + 1} company`, true);
    checkText(job.description, `Experience ${i + 1} description`);
    for (const [j, r] of job.roles.entries()) {
      checkText(r.id, 'Role ID', true);
      checkText(r.start, 'Role start');
      checkText(r.end, 'Role end');
      checkText(r.title, `Experience ${i + 1} role ${j + 1}`, true);
      checkText(r.description, `Role ${j + 1} description`);
      checkArray(r.achievements, `Role ${j + 1} achievement`);
    }
  }
  for (const [i, project] of cv.projects.entries()) {
    checkText(project.id, 'Project ID', true);
    checkText(project.tagline, 'Project tagline');
    checkArray(project.technologies, 'Project technologies');
    checkList(project.links, 'Project links');
    for (const link of project.links) {
      checkText(link.label, 'Project link label');
      checkUrl(link.url, 'Project URL');
    }
    checkText(project.title, `Project ${i + 1} title`, true);
    checkText(project.description, `Project ${i + 1} description`);
  }
  for (const item of cv.education) {
    checkText(item.id, 'Education ID', true);
    for (const key of ['institution', 'program', 'start', 'end', 'details'] as const) {
      checkText(item[key], `Education ${key}`);
    }
  }
  for (const item of cv.certifications) {
    if (item.imageAssetId !== undefined) {
      validateCvAssetId(item.imageAssetId);
    }
    checkText(item.id, 'Certification ID', true);
    for (const key of ['name', 'provider', 'workload', 'issued', 'credentialId'] as const) {
      checkText(item[key], `Certification ${key}`);
    }
    checkUrl(item.verificationUrl, 'Certification URL');
  }
  for (const item of cv.languages) {
    checkText(item.id, 'Language ID', true);
    checkText(item.name, 'Language name');
    checkText(item.proficiency, 'Language proficiency');
  }
  for (const item of cv.skillGroups) {
    checkText(item.id, 'Skill group ID', true);
    checkText(item.category, 'Skill category');
    checkArray(item.skills, 'Skills');
  }
}

export function project(document: CvDocument, locale: Locale): CvLocaleProjection {
  return { schemaVersion: 2, locale, ...document.locales[locale] };
}

export function parseStoredDocument(json: string): CvDocument {
  let content: CvDocument;
  try {
    content = JSON.parse(json) as CvDocument;
  } catch {
    throw new Error('Stored CV JSON is invalid.');
  }
  if (content?.schemaVersion !== 2) {
    throw new Error('Unsupported stored CV schema. An explicit migration is required.');
  }
  for (const locale of locales) {
    const data = content.locales?.[locale];
    if (!data || typeof data !== 'object' || 'schemaVersion' in data || 'locale' in data) {
      throw new Error(`Invalid stored CV locale: ${locale}.`);
    }
    try {
      validateProjection(project(content, locale));
    } catch {
      throw new Error(`Invalid stored CV content for ${locale}.`);
    }
  }
  return content;
}
