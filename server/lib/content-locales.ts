import type { Locale } from '../../app/types/content';

export const locales: readonly Locale[] = ['en', 'ru', 'es'];

export function isLocale(value: unknown): value is Locale {
  return locales.some((locale) => locale === value);
}
