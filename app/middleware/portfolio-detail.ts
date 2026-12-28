import type { Locale } from '~/types/content';

export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.client) {
    return;
  }
  // The layout renders its language links before the page slot during SSR.
  const availableLocales = useState<Locale[]>('site.availableLocales');
  const { data } = await usePortfolioDetail(to, true);
  const page = data.value;
  if (page) {
    availableLocales.value = (['en', 'ru', 'es'] as Locale[]).filter(
      (code) => page.locales[code] !== null,
    );
  }
});
