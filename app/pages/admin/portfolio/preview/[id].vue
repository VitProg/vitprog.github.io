<script setup lang="ts">
import type { AdminPortfolioPageResponse } from '~/types/api';
import type { Locale } from '~/types/content';
definePageMeta({ layout: 'admin', middleware: 'admin-auth' });
useResponseHeader('Cache-Control').value = 'no-store';
const route = useRoute();
const id = String(route.params.id);
const locale = (
  ['en', 'ru', 'es'].includes(String(route.query.locale)) ? String(route.query.locale) : 'en'
) as Locale;
const requestFetch = useRequestFetch();
const { data, error } = await useAsyncData(`admin-portfolio-preview-${id}`, () =>
  requestFetch<AdminPortfolioPageResponse>(`/api/admin/portfolio/${encodeURIComponent(id)}`),
);
if (error.value) {
  throw createError({ statusCode: 404, statusMessage: 'Portfolio preview not found' });
}
useSeoMeta({ title: `Portfolio preview · Vikbite`, robots: 'noindex, nofollow' });
</script>
<template>
  <div class="preview-wrap">
    <p class="preview-notice">Unpublished portfolio preview · {{ locale.toUpperCase() }}</p>
    <PortfolioPageView v-if="data?.page" :page="data.page" :locale="locale" :preview="true" />
  </div>
</template>
<style scoped>
.preview-wrap {
  min-height: 100vh;
  background: #10171c;
  color: #e7f0eb;
}

.preview-notice {
  margin: 0;
  padding: 12px 20px;
  background: #145144;
  color: white;
  text-align: center;
  font:
    600 14px/1.4 Inter,
    system-ui,
    sans-serif;
}
</style>
