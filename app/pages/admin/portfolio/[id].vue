<script setup lang="ts">
import type { AdminPortfolioPageResponse, PortfolioAssetResponse } from '~/types/api';
import { apiErrorMessage } from '~/utils/api-errors';

definePageMeta({ layout: 'admin', middleware: 'admin-auth' });
const route = useRoute();
const id = String(route.params.id);
useSeoMeta({ title: 'Edit portfolio page · Vikbite Admin', robots: 'noindex, nofollow' });
const requestFetch = useRequestFetch();
const { data, refresh } = await useAsyncData(`admin-portfolio-${id}`, () =>
  requestFetch<AdminPortfolioPageResponse>(`/api/admin/portfolio/${encodeURIComponent(id)}`),
);
const page = computed(() => data.value?.page);
const initialContent = () => {
  if (!page.value) {
    return null;
  }
  if (page.value.locales.en || page.value.locales.ru || page.value.locales.es) {
    return page.value;
  }
  return {
    ...page.value,
    locales: {
      ...page.value.locales,
      en: {
        title: 'Project title',
        description: 'Short project description for search and sharing.',
        role: 'Product and engineering',
        blocks: [
          {
            id: 'hero',
            type: 'hero',
            title: 'Project title',
            summary: 'A concise summary of the project and its purpose.',
            role: 'Product and engineering',
          },
          {
            id: 'overview',
            type: 'richText',
            heading: 'Overview',
            text: 'Describe the context, your role, and the product decisions.\n\nUse paragraphs separated by a blank line.',
          },
          {
            id: 'features',
            type: 'featureList',
            heading: 'What it does',
            items: [
              { title: 'Feature title', description: 'Describe a capability and its user value.' },
            ],
          },
        ],
      },
    },
  };
};
const json = ref('');
watch(
  page,
  () => {
    if (!json.value) {
      json.value = JSON.stringify(initialContent(), null, 2);
    }
  },
  { immediate: true },
);
const status = ref('');
const busy = ref(false);
const assetResult = ref('');
async function save() {
  busy.value = true;
  status.value = 'Saving…';
  try {
    const payload = new FormData();
    payload.set('pageJson', json.value);
    await $fetch('/api/admin/portfolio/save', { method: 'POST', body: payload });
    status.value = 'Portfolio page saved.';
    await refresh();
  } catch (error: unknown) {
    status.value = apiErrorMessage(error, 'Could not save page.');
  } finally {
    busy.value = false;
  }
}
async function uploadAsset(event: Event) {
  const form = event.target as HTMLFormElement;
  const payload = new FormData(form);
  busy.value = true;
  assetResult.value = 'Uploading…';
  try {
    const result = await $fetch<PortfolioAssetResponse>('/api/admin/portfolio/assets', {
      method: 'POST',
      body: payload,
    });
    assetResult.value = `Hero snippet:\n"assetId": "${result.id}",\n"alt": "Describe what is visible"\n\nGallery snippet:\n{ "assetId": "${result.id}", "alt": "Describe what is visible" }`;
    form.reset();
  } catch (error: unknown) {
    assetResult.value = apiErrorMessage(error, 'Upload failed.');
  } finally {
    busy.value = false;
  }
}
async function restore(revisionId: string) {
  if (!window.confirm('Restore this portfolio revision?')) {
    return;
  }
  busy.value = true;
  status.value = 'Restoring…';
  try {
    const payload = new FormData();
    payload.set('pageId', id);
    payload.set('revisionId', revisionId);
    await $fetch('/api/admin/portfolio/restore', { method: 'POST', body: payload });
    status.value = 'Revision restored as a new revision.';
    json.value = '';
    await refresh();
  } catch (error: unknown) {
    status.value = apiErrorMessage(error, 'Could not restore revision.');
  } finally {
    busy.value = false;
  }
}
async function removePage() {
  if (!window.confirm('Delete this project page?')) {
    return;
  }
  busy.value = true;
  try {
    const payload = new FormData();
    payload.set('id', id);
    await $fetch('/api/admin/portfolio/delete', { method: 'POST', body: payload });
    await navigateTo('/admin/portfolio?deleted=1');
  } catch (error: unknown) {
    status.value = apiErrorMessage(error, 'Could not delete page.');
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <main class="admin-main">
    <NuxtLink to="/admin/portfolio">← Portfolio pages</NuxtLink>
    <h1>
      {{
        page?.locales.en?.title ??
        page?.locales.ru?.title ??
        page?.locales.es?.title ??
        'New project draft'
      }}
    </h1>
    <p class="meta">
      <span
        >Stable slug: <strong>{{ page?.slug }}</strong></span
      ><span>Saved versions: {{ data?.revisions.length ?? 0 }}</span
      ><span>{{ page?.published ? 'Published' : 'Draft' }}</span>
    </p>
    <p v-if="status" class="status" role="status">{{ status }}</p>
    <section class="admin-card">
      <h2>Page JSON</h2>
      <p>
        Edit structured content only. Supported block types: hero, richText, gallery, featureList,
        steps, quote, metrics, callToAction. Images use stored asset IDs and descriptive alt text.
        Raw HTML is rejected.
      </p>
      <form @submit.prevent="save">
        <label for="page-json">All locales, blocks and publication state</label
        ><textarea id="page-json" v-model="json" spellcheck="false" required />
        <div class="actions">
          <button class="primary" :disabled="busy">Save changes</button
          ><NuxtLink
            v-for="locale in ['en', 'ru', 'es']"
            :key="locale"
            class="button"
            :to="`/admin/portfolio/preview/${id}?locale=${locale}`"
            target="_blank"
            >Preview {{ locale.toUpperCase() }}</NuxtLink
          >
        </div>
      </form>
    </section>
    <section class="admin-card">
      <h2>Screenshot asset library</h2>
      <p>
        Upload raster screenshots (JPEG, PNG, WebP), max 8 MiB each. The returned ID can be used in
        a hero or gallery block. The file stays in SQLite.
      </p>
      <form class="upload" @submit.prevent="uploadAsset">
        <input name="image" type="file" accept="image/jpeg,image/png,image/webp" required /><button
          :disabled="busy"
        >
          Upload image
        </button>
      </form>
      <pre class="snippet">{{ assetResult }}</pre>
    </section>
    <section class="admin-card">
      <h2>Revision history</h2>
      <p v-if="!data?.revisions?.length">No saved revisions yet.</p>
      <ul v-else class="revisions">
        <li v-for="revision in data.revisions" :key="revision.id">
          <time>{{ revision.createdAt }}</time> · {{ revision.actorEmail }}
          <button :disabled="busy" @click="restore(revision.id)">Restore</button>
        </li>
      </ul>
    </section>
    <section class="admin-card danger">
      <h2>Delete page</h2>
      <p>This removes the page from public routes. Revision history remains available.</p>
      <button :disabled="busy" @click="removePage">Delete project page</button>
    </section>
  </main>
</template>
<style scoped>
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 24px;
}

.admin-card textarea {
  min-height: 660px;
  font:
    13px/1.55 ui-monospace,
    SFMono-Regular,
    Consolas,
    monospace;
  tab-size: 2;
  white-space: pre;
}

.actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 16px;
}

.actions .button {
  display: inline-flex;
  align-items: center;
  padding: 0 12px;
}

.upload {
  display: flex;
  gap: 12px;
  align-items: center;
  flex-wrap: wrap;
}

.snippet {
  width: 100%;
  min-height: 78px;
  margin-top: 12px;
  padding: 12px;
  background: #10171c;
  color: #c5d2cd;
  white-space: pre-wrap;
}

.revisions li {
  margin: 12px 0;
}

.revisions button {
  margin-left: 10px;
}

.danger h2 {
  color: #ffaaa7;
}

@media (width <= 600px) {
  .admin-card textarea {
    min-height: 540px;
    font-size: 12px;
  }
}
</style>
