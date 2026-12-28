<script setup lang="ts">
import type { CvActionResponse } from '~/types/api';
import type { Locale } from '~/types/content';
import { apiErrorMessage } from '~/utils/api-errors';

const props = defineProps<{ busy: boolean }>();
const emit = defineEmits<{
  busy: [value: boolean];
  status: [message: string];
  published: [];
}>();
const locales = ['en', 'ru', 'es'] as const;
const previewId = ref('');
const previewUrls = ref<string[]>([]);
const files = reactive<Partial<Record<Locale, File>>>({});

function invalidate() {
  previewId.value = '';
  previewUrls.value = [];
  for (const locale of locales) {
    files[locale] = undefined;
  }
  emit('status', 'Markdown files changed. Preview all languages again before publishing.');
}

async function preview(event: Event) {
  if (props.busy) {
    return;
  }
  const form = event.target as HTMLFormElement;
  previewId.value = '';
  previewUrls.value = [];
  const payload = new FormData();
  for (const locale of locales) {
    const file = (form.elements.namedItem(locale) as HTMLInputElement).files?.[0];
    files[locale] = file;
    if (file) {
      payload.set(locale, file);
    }
  }
  await submit('preview', payload);
}

async function publish() {
  if (
    props.busy ||
    !previewId.value ||
    !window.confirm('Publish all three CV language versions?')
  ) {
    return;
  }
  const payload = new FormData();
  for (const locale of locales) {
    const file = files[locale];
    if (file) {
      payload.set(locale, file);
    }
  }
  payload.set('previewId', previewId.value);
  await submit('publish', payload);
}

async function submit(action: 'preview' | 'publish', payload: FormData) {
  emit('busy', true);
  emit(
    'status',
    action === 'preview' ? 'Preparing all language previews…' : 'Publishing all languages…',
  );
  try {
    const result = await $fetch<CvActionResponse>(`/api/admin/cv/${action}`, {
      method: 'POST',
      body: payload,
    });
    if (action === 'preview') {
      previewId.value = result.previewId ?? '';
      previewUrls.value = (result.previews ?? []).map((item) => item.url);
      emit('status', `${result.changedBlockCount ?? 0} changed blocks across the language set.`);
    } else {
      emit('status', result.cacheWarning ?? `Published revision ${result.revision}.`);
      emit('published');
    }
  } catch (error: unknown) {
    emit('status', apiErrorMessage(error, 'Operation failed.'));
  } finally {
    emit('busy', false);
  }
}
</script>

<template>
  <section class="admin-card">
    <h2>Update all three languages</h2>
    <p>
      Upload EN, RU and ES files together to update all languages in one publication. You can add,
      remove, rename or reorder CV sections.
    </p>
    <form class="batch-form" @submit.prevent="preview">
      <label v-for="locale in locales" :key="locale"
        >{{ locale.toUpperCase() }} Markdown<input
          :name="locale"
          type="file"
          accept=".md,text/markdown,text/plain"
          required
          :disabled="busy"
          @change="invalidate"
      /></label>
      <div class="batch-actions">
        <button class="primary" :disabled="busy">Preview all languages</button
        ><button type="button" :disabled="busy || !previewId" @click="publish">
          Publish all languages
        </button>
      </div>
      <p v-for="url in previewUrls" :key="url">
        <a :href="url" target="_blank" rel="noopener noreferrer">Open language preview ↗</a>
      </p>
    </form>
  </section>
</template>

<style scoped>
.batch-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 16px;
}
</style>
