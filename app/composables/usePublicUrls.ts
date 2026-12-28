import type { Locale } from '~/types/content';

export function usePublicUrls() {
  const siteUrl = useRuntimeConfig().public.siteUrl.replace(/\/+$/, '');
  const homeUrl = (locale: Locale) => (locale === 'en' ? `${siteUrl}/` : `${siteUrl}/${locale}/`);
  const portfolioPath = (locale: Locale, slug?: string) =>
    `${locale === 'en' ? '' : `/${locale}`}/portfolio/${slug ? `${slug}/` : ''}`;
  const portfolioUrl = (locale: Locale, slug?: string) => siteUrl + portfolioPath(locale, slug);

  return { siteUrl, homeUrl, portfolioPath, portfolioUrl };
}
