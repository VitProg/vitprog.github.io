<script setup lang="ts">
import { storeToRefs } from 'pinia';
import type {
  CvEditorPreviewResponse,
  CvEditorPublishResponse,
  AdminCvResponse,
} from '~/types/api';
import type { CvLocaleProjection, Locale } from '~/types/content';
import { useAdminCvEditorStore } from '~/stores/admin-cv-editor';
import { apiErrorMessage } from '~/utils/api-errors';

definePageMeta({ layout: 'admin', middleware: 'admin-auth' });
useSeoMeta({ title: 'Edit CV · Vikbite Admin', robots: 'noindex, nofollow' });

const route = useRoute();
const locales: Locale[] = ['en', 'ru', 'es'];
const requestedLocale = (
  locales.includes(String(route.query.locale) as Locale) ? String(route.query.locale) : 'en'
) as Locale;
const requestFetch = useRequestFetch();
const { data: cvData } = await useAsyncData('cv-editor-data', () =>
  requestFetch<AdminCvResponse>('/api/admin/cv'),
);
const source = cvData.value?.projections?.[requestedLocale];
const editor = useAdminCvEditorStore();
editor.initialize(requestedLocale, source, cvData.value?.document?.revision ?? 0);

const {
  locale,
  projection,
  baseRevision,
  previewId,
  previewing,
  publishing,
  locked,
  status,
  version,
  previewLinks,
} = storeToRefs(editor);
const busy = computed(() => previewing.value || locked.value);
let disposed = false;
let leavingAfterPublish = false;

function setLocale(event: Event) {
  const select = event.target as HTMLSelectElement;
  const next = select.value;
  select.value = locale.value;
  if (locked.value || !locales.includes(next as Locale)) {
    return;
  }
  if (!editor.confirmDiscard('Discard your unsaved edits and switch language?')) {
    return;
  }
  window.location.assign(`/admin/cv/editor?locale=${next}`);
}

const stopWatching = watch(
  projection,
  (value) => {
    if (value) {
      editor.invalidatePreview();
    }
  },
  { deep: true, flush: 'sync' },
);

async function preview() {
  if (busy.value) {
    return;
  }
  const submittedVersion = version.value;
  previewing.value = true;
  status.value = 'Preparing preview…';
  previewId.value = '';
  previewLinks.value = [];

  try {
    const result = await $fetch<CvEditorPreviewResponse>('/api/admin/cv/editor/preview', {
      method: 'POST',
      body: {
        locale: locale.value,
        projection: projection.value,
        baseRevision: baseRevision.value,
      },
    });

    if (disposed || !projection.value) {
      return;
    }
    if (submittedVersion !== version.value) {
      status.value = 'The form changed while previewing. Preview again before publishing.';
      return;
    }

    previewId.value = result.previewId;
    previewLinks.value = result.previews ?? [];
    status.value = `${result.changedBlockCount ?? 0} fields changed. Open the preview to review it.`;
  } catch (error: unknown) {
    if (!disposed && submittedVersion === version.value) {
      status.value = apiErrorMessage(error, 'Could not prepare preview.');
    }
  } finally {
    if (!disposed) {
      previewing.value = false;
    }
  }
}

async function publish() {
  if (
    busy.value ||
    !projection.value ||
    !previewId.value ||
    !window.confirm('Publish this CV update now?')
  ) {
    return;
  }
  const submitted = JSON.parse(JSON.stringify(projection.value)) as CvLocaleProjection;
  publishing.value = true;
  status.value = 'Publishing…';

  try {
    const result = await $fetch<CvEditorPublishResponse>('/api/admin/cv/editor/publish', {
      method: 'POST',
      body: {
        locale: locale.value,
        projection: submitted,
        previewId: previewId.value,
        baseRevision: baseRevision.value,
      },
    });
    status.value = result.cacheWarning ?? `Published revision ${result.revision}.`;
    editor.initial = submitted;
    baseRevision.value = result.revision;
    previewId.value = '';
    previewLinks.value = [];
    if (editor.dirty) {
      status.value += ' New edits remain unpublished. Preview them before publishing again.';
      return;
    }
    leavingAfterPublish = true;
    await navigateTo('/admin/cv');
  } catch (error: unknown) {
    status.value = apiErrorMessage(error, 'Could not publish CV.');
  } finally {
    leavingAfterPublish = false;
    if (!disposed) {
      publishing.value = false;
    }
  }
}

onBeforeRouteLeave(() => {
  if ((publishing.value && !leavingAfterPublish) || (editor.signingOut && projection.value)) {
    return false;
  }
  if (!editor.confirmDiscard('Leave without publishing your unsaved edits?')) {
    return false;
  }
});

onBeforeUnmount(() => {
  disposed = true;
  stopWatching();
  editor.clear();
});
</script>

<template>
  <main v-if="projection" class="admin-main cv-editor">
    <NuxtLink to="/admin/cv">← CV import and revisions</NuxtLink>

    <header class="editor-heading">
      <div>
        <h1>Edit CV</h1>
        <p class="muted">
          Edit named fields, preview the public page, then publish the selected language.
        </p>
      </div>
      <label class="language-picker">
        Language
        <select :value="locale" :disabled="locked" @change="setLocale">
          <option value="en">English</option>
          <option value="ru">Русский</option>
          <option value="es">Español</option>
        </select>
      </label>
    </header>

    <p class="editor-hint">
      Edit entries and add or remove items for this language. To reorder entries, import an updated
      Markdown file for this language.
    </p>

    <fieldset class="editor-fields" :disabled="locked">
      <AdminCvProfileSection
        v-model:name="projection.name"
        v-model:role="projection.role"
        v-model:headline="projection.headline"
        v-model:header-lines="projection.headerLines"
      />
      <AdminCvAboutSection v-model="projection.about" />
      <AdminCvExperienceSection v-model="projection.experience" />
      <AdminCvProjectsSection v-model="projection.projects" />
      <AdminCvEducationSection v-model="projection.education" />
      <AdminCvCertificationsSection v-model="projection.certifications" />
      <AdminCvLanguagesSection v-model="projection.languages" />
      <AdminCvSkillsSection
        v-model:top-skills="projection.topSkills"
        v-model:skill-groups="projection.skillGroups"
      />
      <AdminCvContactsSection v-model="projection.contacts" />
    </fieldset>

    <div class="actions">
      <button class="primary" :disabled="busy" @click="preview">Preview changes</button>
      <button :disabled="busy || !previewId" @click="publish">Publish</button>
      <p class="status" role="status" aria-live="polite">{{ status }}</p>
      <div v-if="previewLinks.length" class="preview-links">
        <a
          v-for="link in previewLinks"
          :key="link.url"
          :href="link.url"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open {{ link.locale.toUpperCase() }} preview ↗
        </a>
      </div>
    </div>
  </main>

  <main v-else class="admin-main">
    <h1>CV editor</h1>
    <p class="status">Could not load CV data.</p>
  </main>
</template>

<style>
.cv-editor .editor-fields {
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}

.cv-editor .editor-heading {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 20px;
  margin: 20px 0;
}

.cv-editor .editor-heading h1,
.cv-editor .editor-section h2,
.cv-editor .field-card h3,
.cv-editor .nested-card h4 {
  margin-top: 0;
}

.cv-editor .language-picker {
  width: 170px;
  flex: 0 0 auto;
}

.cv-editor .editor-hint {
  margin: 18px 0;
  padding: 14px 17px;
  border: 1px solid #34464b;
  border-radius: 10px;
  color: #b8c8c2;
  background: #172228;
}

.cv-editor .editor-section {
  margin-top: 18px;
}

.cv-editor .field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.cv-editor .field-grid .field-wide {
  grid-column: 1 / -1;
}

.cv-editor .field-card {
  margin-top: 16px;
  padding: 20px;
  border: 1px solid #34464b;
  border-radius: 12px;
  background: #172228;
}

.cv-editor .field-card h3 {
  margin-bottom: 15px;
}

.cv-editor .field-card > label,
.cv-editor .list-row {
  display: block;
  margin-top: 14px;
}

.cv-editor .list-heading {
  margin-top: 18px;
  font-weight: 700;
}

.cv-editor .field-card > label:first-of-type {
  margin-top: 0;
}

.cv-editor .nested-card {
  margin-top: 18px;
  padding: 18px;
  border: 1px solid #31464c;
  border-radius: 10px;
  background: #111c21;
}

.cv-editor .nested-card h4 {
  margin-bottom: 14px;
}

.cv-editor .long-text {
  min-height: 120px;
}

.cv-editor .compact-card {
  padding: 16px;
}

.cv-editor .actions {
  position: sticky;
  bottom: 12px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 22px;
  padding: 14px;
  border: 1px solid #40535a;
  border-radius: 12px;
  background: #10171cf2;
  box-shadow: 0 8px 30px #0006;
}

.cv-editor .actions .status {
  flex: 1 1 220px;
  margin: 0;
}

.cv-editor .preview-links {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  width: 100%;
}

@media (width <= 680px) {
  .cv-editor .editor-heading {
    align-items: flex-start;
    flex-direction: column;
  }

  .cv-editor .language-picker {
    width: 100%;
  }

  .cv-editor .field-grid {
    grid-template-columns: 1fr;
  }

  .cv-editor .field-grid .field-wide {
    grid-column: auto;
  }
}
</style>
