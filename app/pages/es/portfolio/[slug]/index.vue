<script setup lang="ts">
import type { Locale, PortfolioPage } from '~/types/content';
const route = useRoute();
const locale: Locale = 'es';
const slug = String(route.params.slug ?? '');
const { data: page, error } = await useFetch<PortfolioPage>(
  `/api/public/portfolio/${encodeURIComponent(slug)}`,
  { query: { locale } },
);
if (error.value || !page.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: 'Proyecto no encontrado',
  });
}
const langState = useState<Locale[]>('site.availableLocales', () => ['en', 'ru', 'es']);
if (page.value) {
  langState.value = (['en', 'ru', 'es'] as Locale[]).filter(
    (code) => page.value?.locales[code] !== null,
  );
}
</script>
<template><PortfolioPageView v-if="page" :page="page" :locale="locale" /></template>
