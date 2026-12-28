<script setup lang="ts">
import type { Locale } from '~/types/content';
import { apiErrorMessage } from '~/utils/api-errors';

const locale = ref<Locale>('en');
const variant = ref<'full' | 'short'>('full');
const format = ref<'md' | 'json'>('md');
const downloading = ref(false);
const status = ref('');

async function download() {
  if (downloading.value) {
    return;
  }
  const selection = { locale: locale.value, variant: variant.value, format: format.value };
  downloading.value = true;
  status.value = 'Preparing export…';
  try {
    const blob = await $fetch<Blob>('/api/admin/cv/export', {
      query: selection,
      responseType: 'blob',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Viktor_Zhokhov_${selection.locale.toUpperCase()}${selection.variant === 'short' ? '_short' : ''}.${selection.format}`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.value = 'Export downloaded.';
  } catch (error: unknown) {
    status.value = apiErrorMessage(error, 'Could not export CV.');
  } finally {
    downloading.value = false;
  }
}
</script>

<template>
  <section class="admin-card">
    <h2>Export CV</h2>
    <p>Download the published CV. Short CV uses the same content as the two-page PDF.</p>
    <form class="export-form" @submit.prevent="download">
      <label>
        Language
        <select v-model="locale" :disabled="downloading">
          <option value="en">English</option>
          <option value="ru">Русский</option>
          <option value="es">Español</option>
        </select>
      </label>
      <label>
        Version
        <select v-model="variant" :disabled="downloading">
          <option value="full">Full CV</option>
          <option value="short">Short CV</option>
        </select>
      </label>
      <label>
        Format
        <select v-model="format" :disabled="downloading">
          <option value="md">Markdown (.md)</option>
          <option value="json">Structured JSON (.json)</option>
        </select>
      </label>
      <button class="primary" :disabled="downloading">
        {{ downloading ? 'Preparing…' : 'Download CV' }}
      </button>
    </form>
    <p class="muted">
      <a href="/schemas/cv-export-v1.schema.json" target="_blank" rel="noopener noreferrer"
        >JSON Schema v1 ↗</a
      >
    </p>
    <p class="status" role="status" aria-live="polite">{{ status }}</p>
  </section>
</template>

<style scoped>
.export-form {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
  align-items: end;
  gap: 16px;
}

.export-form label {
  display: grid;
  gap: 7px;
  margin: 0;
}

@media (width <= 760px) {
  .export-form {
    grid-template-columns: 1fr;
  }
}
</style>
