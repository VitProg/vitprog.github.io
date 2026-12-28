import { readLimitedFormData } from './form-data';
import { isLocale, type Locale } from './cv';

const MAX_FORM_BYTES = 3 * 1024 * 1024;

export function readCvFormData(request: Request): Promise<FormData> {
  return readLimitedFormData(request, MAX_FORM_BYTES);
}

const MAX_FILE_BYTES = 1024 * 1024;
const locales: Locale[] = ['en', 'ru', 'es'];

export type CvUpload =
  | { kind: 'single'; locale: Locale; markdown: string }
  | { kind: 'batch'; sources: Record<Locale, string> };

async function readMarkdownFile(value: FormDataEntryValue | null, label: string): Promise<string> {
  if (!(value instanceof File)) {
    throw new Error(`Choose a Markdown file for ${label}.`);
  }
  if (!/\.md$/i.test(value.name)) {
    throw new Error(`${label.toUpperCase()} upload must use a .md file.`);
  }
  if (value.size === 0) {
    throw new Error(`${label.toUpperCase()} Markdown file is empty.`);
  }
  if (value.size > MAX_FILE_BYTES) {
    throw new Error(`${label.toUpperCase()} Markdown file exceeds 1 MiB.`);
  }
  return value.text();
}

export async function readCvUpload(form: FormData): Promise<CvUpload> {
  const hasBatchFile = locales.some((locale) => form.has(locale));
  if (hasBatchFile) {
    const sources = {} as Record<Locale, string>;
    for (const locale of locales) {
      sources[locale] = await readMarkdownFile(form.get(locale), locale);
    }
    return { kind: 'batch', sources };
  }

  const localeValue = form.get('locale');
  if (!isLocale(localeValue)) {
    throw new Error('Choose EN, RU, or ES.');
  }
  return {
    kind: 'single',
    locale: localeValue,
    markdown: await readMarkdownFile(form.get('file'), localeValue),
  };
}
