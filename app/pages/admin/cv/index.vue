<script setup lang="ts">
import type { AdminCvResponse, CvActionResponse } from '~/types/api';
import { apiErrorMessage } from '~/utils/api-errors';

definePageMeta({ layout: 'admin', middleware: 'admin-auth' });
useSeoMeta({ title: 'CV editor · Vikbite', robots: 'noindex, nofollow' });
const locales = ['en', 'ru', 'es'] as const;
const requestFetch = useRequestFetch();
const { data, refresh } = await useAsyncData('admin-cv', () =>
  requestFetch<AdminCvResponse>('/api/admin/cv'),
);
const status = ref('');
const busy = ref(false);
const previewIds = reactive<Record<string, string>>({});
const previewUrls = reactive<Record<string, string[]>>({});
const selectedFiles = reactive<Record<string, File | undefined>>({});
const batchPreviewId = ref('');
const batchPreviewUrls = ref<string[]>([]);
const batchFiles = reactive<Record<string, File | undefined>>({});
async function upload(event: Event, locale: string, action: 'preview' | 'publish') {
  const form = event.target as HTMLFormElement;
  const file = (form.elements.namedItem('file') as HTMLInputElement).files?.[0];
  if (!file) {
    return;
  }
  selectedFiles[locale] = file;
  if (action === 'publish' && !window.confirm(`Publish the ${locale.toUpperCase()} CV update?`)) {
    return;
  }
  const payload = new FormData();
  payload.set('locale', locale);
  payload.set('file', file);
  if (action === 'publish') {
    payload.set('previewId', previewIds[locale] ?? '');
  }
  busy.value = true;
  status.value = action === 'preview' ? 'Preparing preview…' : 'Publishing…';
  try {
    const result = await $fetch<CvActionResponse>(`/api/admin/cv/${action}`, {
      method: 'POST',
      body: payload,
    });
    if (action === 'preview') {
      previewIds[locale] = result.previewId ?? '';
      previewUrls[locale] = (result.previews ?? []).map((preview) => preview.url);
      status.value = `${result.changedBlockCount ?? 0} changed blocks. Preview is ready.`;
    } else {
      status.value = result.cacheWarning ?? `Published revision ${result.revision}.`;
      await refresh();
    }
  } catch (error: unknown) {
    status.value = apiErrorMessage(error, 'Operation failed.');
  } finally {
    busy.value = false;
  }
}
function publishLocale(locale: string) {
  const file = selectedFiles[locale];
  if (!file || !previewIds[locale]) {
    return;
  }
  if (!window.confirm(`Publish the ${locale.toUpperCase()} CV update?`)) {
    return;
  }
  void (async () => {
    busy.value = true;
    status.value = 'Publishing…';
    const payload = new FormData();
    payload.set('locale', locale);
    payload.set('file', file);
    payload.set('previewId', previewIds[locale]!);
    try {
      const result = await $fetch<CvActionResponse>('/api/admin/cv/publish', {
        method: 'POST',
        body: payload,
      });
      status.value = result.cacheWarning ?? `Published revision ${result.revision}.`;
      await refresh();
    } catch (error: unknown) {
      status.value = apiErrorMessage(error, 'Could not publish CV.');
    } finally {
      busy.value = false;
    }
  })();
}
function invalidateLocale(locale: string) {
  selectedFiles[locale] = undefined;
  previewIds[locale] = '';
  previewUrls[locale] = [];
  status.value = 'Markdown file changed. Preview it again before publishing.';
}
function invalidateBatch() {
  batchPreviewId.value = '';
  batchPreviewUrls.value = [];
  for (const locale of locales) {
    batchFiles[locale] = undefined;
  }
  status.value = 'Markdown files changed. Preview all languages again before publishing.';
}
async function restore(revisionId: string) {
  if (
    !window.confirm(
      'Restore this CV revision? The current published CV will be saved as a new revision.',
    )
  ) {
    return;
  }
  busy.value = true;
  status.value = 'Restoring revision…';
  try {
    const result = await $fetch<CvActionResponse>('/api/admin/cv/restore', {
      method: 'POST',
      body: new URLSearchParams({ revisionId }),
    });
    status.value = `Restored as revision ${result.revision}.`;
    await refresh();
  } catch (error: unknown) {
    status.value = apiErrorMessage(error, 'Could not restore this revision.');
  } finally {
    busy.value = false;
  }
}
async function batch(action: 'preview' | 'publish', event?: Event) {
  if (action === 'publish' && !window.confirm('Publish all three CV language versions?')) {
    return;
  }
  const form = event?.target as HTMLFormElement | undefined;
  if (action === 'preview' && form) {
    for (const locale of locales) {
      batchFiles[locale] = (form.elements.namedItem(locale) as HTMLInputElement).files?.[0];
    }
  }
  const payload = new FormData();
  if (action === 'preview' && form) {
    for (const locale of locales) {
      const file = batchFiles[locale];
      if (file) {
        payload.set(locale, file);
      }
    }
  }
  if (action === 'publish') {
    for (const locale of locales) {
      const file = batchFiles[locale];
      if (file) {
        payload.set(locale, file);
      }
    }
  }
  if (action === 'publish') {
    payload.set('previewId', batchPreviewId.value);
  }
  busy.value = true;
  status.value =
    action === 'preview' ? 'Preparing all language previews…' : 'Publishing all languages…';
  try {
    const result = await $fetch<CvActionResponse>(`/api/admin/cv/${action}`, {
      method: 'POST',
      body: payload,
    });
    if (action === 'preview') {
      batchPreviewId.value = result.previewId ?? '';
      batchPreviewUrls.value = (result.previews ?? []).map((preview) => preview.url);
      status.value = `${result.changedBlockCount ?? 0} changed blocks across the language set.`;
    } else {
      status.value = `Published revision ${result.revision}.`;
      await refresh();
    }
  } catch (error: unknown) {
    status.value = apiErrorMessage(error, 'Operation failed.');
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <main class="admin-main">
    <h1>CV editor</h1>
    <p class="muted">
      Published revision {{ data?.document?.revision ?? '—' }} ·
      {{ data?.document?.updatedAt ?? 'updated time unavailable' }}
    </p>
    <p>
      <NuxtLink class="button" to="/admin/cv/editor?locale=en"
        >Edit every text field directly</NuxtLink
      >
    </p>
    <section class="admin-card">
      <h2>Import Markdown</h2>
      <p>
        Upload one language, preview it in the public CV layout, then publish. Use the same section
        structure across all three locales.
      </p>
      <div class="locale-grid">
        <article v-for="locale in locales" :key="locale" class="locale-card">
          <h3>{{ locale.toUpperCase() }}</h3>
          <p class="muted">
            {{ data?.sources?.[locale] ? 'Markdown source is available' : 'No source imported' }}
          </p>
          <form @submit.prevent="upload($event, locale, 'preview')">
            <label :for="`file-${locale}`">Markdown file</label
            ><input
              :id="`file-${locale}`"
              name="file"
              type="file"
              accept=".md,text/markdown,text/plain"
              required
              @change="invalidateLocale(locale)"
            /><button class="primary" :disabled="busy">Preview {{ locale.toUpperCase() }}</button
            ><button
              type="button"
              :disabled="busy || !previewIds[locale]"
              @click="publishLocale(locale)"
            >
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
      <p class="status" role="status" aria-live="polite">{{ status }}</p>
    </section>
    <section class="admin-card">
      <h2>Update all three languages</h2>
      <p>
        Upload matching EN, RU and ES files together when adding, removing, renaming or reordering
        CV sections.
      </p>
      <form class="batch-form" @submit.prevent="batch('preview', $event)">
        <label v-for="locale in locales" :key="locale"
          >{{ locale.toUpperCase() }} Markdown<input
            :name="locale"
            type="file"
            accept=".md,text/markdown,text/plain"
            required
            @change="invalidateBatch"
        /></label>
        <div>
          <button class="primary" :disabled="busy">Preview all languages</button
          ><button type="button" :disabled="busy || !batchPreviewId" @click="batch('publish')">
            Publish all languages
          </button>
        </div>
        <p v-for="url in batchPreviewUrls" :key="url">
          <a :href="url" target="_blank" rel="noopener noreferrer">Open language preview ↗</a>
        </p>
      </form>
    </section>
    <section class="admin-card">
      <h2>Recent revisions</h2>
      <p v-if="!data?.revisions?.length" class="muted">No published revisions yet.</p>
      <ul class="revision-list">
        <li v-for="revision in data?.revisions ?? []" :key="revision.id">
          <div>
            <strong>{{ revision.createdAt }}</strong>
            <div class="muted">{{ revision.actorEmail ?? 'System' }}</div>
          </div>
          <button :disabled="busy" @click="restore(revision.id)">Restore revision</button>
        </li>
      </ul>
    </section>
  </main>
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

.revision-list {
  padding: 0;
  list-style: none;
}

.revision-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 0;
  border-top: 1px solid #33444a;
}

@media (width <=760px) {
  .locale-grid {
    grid-template-columns: 1fr;
  }
}

@media (width <=520px) {
  .revision-list li {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
