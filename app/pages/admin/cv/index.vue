<script setup lang="ts">
import LocaleImport from '~/components/admin/cv-import/LocaleImport.vue';
import BatchImport from '~/components/admin/cv-import/BatchImport.vue';
import RevisionHistory from '~/components/admin/cv-import/RevisionHistory.vue';
import CvExport from '~/components/admin/cv-export/CvExport.vue';
import type { AdminCvResponse } from '~/types/api';

definePageMeta({ layout: 'admin', middleware: 'admin-auth' });
useSeoMeta({ title: 'CV editor · Vikbite', robots: 'noindex, nofollow' });
const requestFetch = useRequestFetch();
const { data, refresh } = await useAsyncData('admin-cv', () =>
  requestFetch<AdminCvResponse>('/api/admin/cv'),
);
const status = ref('');
const operationBusy = ref(false);
const refreshing = ref(false);
const busy = computed(() => operationBusy.value || refreshing.value);

async function refreshPublished() {
  refreshing.value = true;
  try {
    await refresh();
  } finally {
    refreshing.value = false;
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
    <p class="status" role="status" aria-live="polite">{{ status }}</p>
    <CvExport />
    <LocaleImport
      :sources="data?.sources"
      :busy="busy"
      @busy="operationBusy = $event"
      @status="status = $event"
      @published="refreshPublished"
    />
    <BatchImport
      :busy="busy"
      @busy="operationBusy = $event"
      @status="status = $event"
      @published="refreshPublished"
    />
    <RevisionHistory
      :revisions="data?.revisions"
      :busy="busy"
      @busy="operationBusy = $event"
      @status="status = $event"
      @published="refreshPublished"
    />
  </main>
</template>
