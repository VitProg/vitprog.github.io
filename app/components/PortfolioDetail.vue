<script setup lang="ts">
const route = useRoute();
const locale = portfolioLocale(route);
const notFound = {
  en: 'Project not found',
  ru: 'Проект не найден',
  es: 'Proyecto no encontrado',
};
// The middleware has already populated the server-side fetch entry.
const { data: page, error } = await usePortfolioDetail(route, import.meta.client);
if (error.value || !page.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: notFound[locale],
  });
}
</script>

<template>
  <PortfolioPageView v-if="page" :page="page" :locale="locale" />
</template>
