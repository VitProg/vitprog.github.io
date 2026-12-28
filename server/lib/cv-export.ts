import type { CvLocaleProjection, Locale } from '../../app/types/content';
import { getPublishedCv } from './cv';
import { cvProjectionToMarkdown } from './cv-editor';
import { getShortCvContent } from './cv-short-pdf';
import type { EarlierExperience } from './cv-short-content';

export const cvExportSchemaUrl = 'https://vikbite.eu/schemas/cv-export-v1.schema.json';
export type CvExportVariant = 'full' | 'short';
export interface CvExportDocument {
  $schema: typeof cvExportSchemaUrl;
  exportVersion: 1;
  variant: CvExportVariant;
  cv: CvLocaleProjection;
  earlierExperience: EarlierExperience[];
}

export async function getCvExport(
  locale: Locale,
  variant: CvExportVariant,
): Promise<CvExportDocument> {
  const content =
    variant === 'short'
      ? await getShortCvContent(locale)
      : { cv: getPublishedCv(locale), earlierExperience: [] };
  return { $schema: cvExportSchemaUrl, exportVersion: 1, variant, ...content };
}

export function cvExportMarkdown(document: CvExportDocument): string {
  return cvProjectionToMarkdown(document.cv.locale, document.cv, {
    earlierExperience: document.earlierExperience,
    includeMedia: document.variant === 'full',
  }).markdown;
}
