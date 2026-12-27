<script setup lang="ts">
import type { CvPreviewResponse } from '~/types/api';
definePageMeta({ layout: 'admin', middleware: 'admin-auth' });
useResponseHeader('Cache-Control').value = 'no-store';
const route = useRoute();
const id = String(route.params.id);
const requestFetch = useRequestFetch();
const { data, error } = await useAsyncData(`admin-cv-preview-${id}`, () =>
  requestFetch<CvPreviewResponse>(`/api/admin/cv/preview/${encodeURIComponent(id)}`),
);
if (error.value) {
  throw createError({ statusCode: 404, statusMessage: 'CV preview not found' });
}
useSeoMeta({ title: 'CV preview · Vikbite', robots: 'noindex, nofollow' });
</script>
<template>
  <div class="preview-wrap">
    <p class="preview-notice">Unpublished CV preview · {{ data?.locale?.toUpperCase() }}</p>
    <CvDocument v-if="data?.projection" :cv="data.projection" :preview="true" />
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
