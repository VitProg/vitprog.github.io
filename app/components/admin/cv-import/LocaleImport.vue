<script setup lang="ts">
import type { AdminCvResponse, CvActionResponse } from '~/types/api';
import type { Locale } from '~/types/content';
import { apiErrorMessage } from '~/utils/api-errors';

const props = defineProps<{ sources?: AdminCvResponse['sources']; busy: boolean }>();
const emit = defineEmits<{
  busy: [value: boolean];
  status: [message: string];
  published: [];
}>();
const locales = ['en', 'ru', 'es'] as const;
const previewIds = reactive<Partial<Record<Locale, string>>>({});
const previewUrls = reactive<Partial<Record<Locale, string[]>>>({});
const selectedFiles = reactive<Partial<Record<Locale, File>>>({});

function invalidate(locale: Locale) {
  selectedFiles[locale] = undefined;
  previewIds[locale] = '';
  previewUrls[locale] = [];
  emit('status', 'Markdown file changed. Preview it again before publishing.');
}

async function preview(event: Event, locale: Locale) {
  if (props.busy) {
    return;
  }
  const form = event.target as HTMLFormElement;
  const file = (form.elements.namedItem('file') as HTMLInputElement).files?.[0];
  if (!file) {
    return;
  }
  selectedFiles[locale] = file;
  previewIds[locale] = '';
  previewUrls[locale] = [];
  const payload = new FormData();
  payload.set('locale', locale);
  payload.set('file', file);
  emit('busy', true);
  emit('status', 'Preparing preview…');
  try {
    const result = await $fetch<CvActionResponse>('/api/admin/cv/preview', {
      method: 'POST',
      body: payload,
    });
    previewIds[locale] = result.previewId ?? '';
    previewUrls[locale] = (result.previews ?? []).map((item) => item.url);
    emit('status', `${result.changedBlockCount ?? 0} changed blocks. Preview is ready.`);
  } catch (error: unknown) {
    emit('status', apiErrorMessage(error, 'Operation failed.'));
  } finally {
    emit('busy', false);
  }
}

async function publish(locale: Locale) {
  if (props.busy) {
    return;
  }
  const file = selectedFiles[locale];
  const previewId = previewIds[locale];
  if (!file || !previewId) {
    return;
  }
  if (!window.confirm(`Publish the ${locale.toUpperCase()} CV update?`)) {
    return;
  }
  emit('busy', true);
  emit('status', 'Publishing…');
  const payload = new FormData();
  payload.set('locale', locale);
  payload.set('file', file);
  payload.set('previewId', previewId);
  try {
    const result = await $fetch<CvActionResponse>('/api/admin/cv/publish', {
      method: 'POST',
      body: payload,
    });
    emit('status', result.cacheWarning ?? `Published revision ${result.revision}.`);
    emit('published');
  } catch (error: unknown) {
    emit('status', apiErrorMessage(error, 'Could not publish CV.'));
  } finally {
    emit('busy', false);
  }
}
</script>

<template>
  <section class="admin-card">
    <h2>Import Markdown</h2>
    <p>
      Upload one language, preview it in the public CV layout, then publish. Keep corresponding
      sections aligned across languages. Languages may contain different entries.
    </p>
    <div class="locale-grid">
      <article v-for="locale in locales" :key="locale" class="locale-card">
        <h3>{{ locale.toUpperCase() }}</h3>
        <p class="muted">
          {{ sources?.[locale] ? 'Markdown source is available' : 'No source imported' }}
        </p>
        <form @submit.prevent="preview($event, locale)">
          <label :for="`file-${locale}`">Markdown file</label
          ><input
            :id="`file-${locale}`"
            name="file"
            type="file"
            accept=".md,text/markdown,text/plain"
            required
            :disabled="busy"
            @change="invalidate(locale)"
          /><button class="primary" :disabled="busy">Preview {{ locale.toUpperCase() }}</button
          ><button type="button" :disabled="busy || !previewIds[locale]" @click="publish(locale)">
            Publish {{ locale.toUpperCase() }}
          </button>
        </form>
        <p v-for="url in previewUrls[locale] ?? []" :key="url">
          <a :href="url" target="_blank" rel="noopener noreferrer"
            >Open {{ locale.toUpperCase() }} preview ↗</a
          >
        </p>
      </article>
    </div>
  </section>
</template>

<style scoped>
.locale-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.locale-card {
  min-width: 0;
  padding: 18px;
  border: 1px solid #33444a;
  border-radius: 12px;
  background: #172228;
}

.locale-card h3 {
  margin: 0;
}

.locale-card input[type='file'] {
  display: block;
  width: 100%;
  margin-bottom: 10px;
}

.locale-card button {
  margin: 7px 8px 0 0;
}

@media (width <= 760px) {
  .locale-grid {
    grid-template-columns: 1fr;
  }
}
</style>
