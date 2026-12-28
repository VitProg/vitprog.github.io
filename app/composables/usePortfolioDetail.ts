import type { RouteLocationNormalized } from 'vue-router';
import type { Locale, PortfolioPage } from '~/types/content';

export function portfolioLocale(route: RouteLocationNormalized): Locale {
  const locale = route.meta.portfolioLocale;
  return locale === 'ru' || locale === 'es' ? locale : 'en';
}

export function usePortfolioDetail(route: RouteLocationNormalized, immediate: boolean) {
  const locale = portfolioLocale(route);
  const slug = String(route.params.slug ?? '');
  return useFetch<PortfolioPage>(`/api/public/portfolio/${encodeURIComponent(slug)}`, {
    key: `portfolio-detail:${locale}:${slug}`,
    query: { locale },
    immediate,
  });
}
