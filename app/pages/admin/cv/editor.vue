<script setup lang="ts">
import { storeToRefs } from 'pinia';
import type {
  CvEditorPreviewResponse,
  CvEditorPublishResponse,
  AdminCvResponse,
} from '~/types/api';
import type {
  CvExperience,
  CvExperienceRole,
  CvProject,
  CvEducation,
  CvCertification,
  CvLanguage,
  CvSkillGroup,
  CvContact,
  Locale,
} from '~/types/content';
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

const { locale, projection, baseRevision, previewId, busy, status, version, dirty, previewLinks } =
  storeToRefs(editor);
const allowLeave = ref(false);

function setLocale(next: string) {
  if (!locales.includes(next as Locale)) {
    return;
  }
  if (dirty.value && !window.confirm('Discard your unsaved edits and switch language?')) {
    return;
  }
  window.location.assign(`/admin/cv/editor?locale=${next}`);
}

function invalidatePreview() {
  editor.invalidatePreview();
}

function newId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}
function newRole(): CvExperienceRole {
  return { id: newId('role'), title: '', start: '', end: '', description: '', achievements: [] };
}
function newExperience(): CvExperience {
  return {
    id: newId('experience'),
    company: '',
    title: '',
    employmentType: '',
    start: '',
    end: '',
    location: '',
    domain: '',
    description: '',
    roles: [newRole()],
    technologies: [],
  };
}
function newProject(): CvProject {
  return {
    id: newId('project'),
    title: '',
    tagline: '',
    description: '',
    technologies: [],
    links: [],
  };
}
function newEducation(): CvEducation {
  return { id: newId('education'), institution: '', program: '', start: '', end: '', details: '' };
}
function newCertification(): CvCertification {
  return {
    id: newId('certification'),
    name: '',
    provider: '',
    workload: '',
    issued: '',
    credentialId: '',
    verificationUrl: '',
  };
}
function newLanguage(): CvLanguage {
  return { id: newId('language'), name: '', proficiency: '' };
}
function newSkillGroup(): CvSkillGroup {
  return { id: newId('skill-group'), category: '', skills: [] };
}
function newContact(): CvContact {
  return { id: newId('contact'), label: '', value: '', url: '' };
}

async function preview() {
  const submittedVersion = version.value;
  busy.value = true;
  status.value = 'Preparing preview…';
  previewId.value = '';

  try {
    const result = await $fetch<CvEditorPreviewResponse>('/api/admin/cv/editor/preview', {
      method: 'POST',
      body: {
        locale: locale.value,
        projection: projection.value,
        baseRevision: baseRevision.value,
      },
    });

    if (submittedVersion !== version.value) {
      status.value = 'The form changed while previewing. Preview again before publishing.';
      return;
    }

    previewId.value = result.previewId;
    previewLinks.value = result.previews ?? [];
    status.value = `${result.changedBlockCount ?? 0} fields changed. Open the preview to review it.`;
  } catch (error: unknown) {
    status.value = apiErrorMessage(error, 'Could not prepare preview.');
  } finally {
    busy.value = false;
  }
}

async function publish() {
  if (!previewId.value || !window.confirm('Publish this CV update now?')) {
    return;
  }
  busy.value = true;
  status.value = 'Publishing…';

  try {
    const result = await $fetch<CvEditorPublishResponse>('/api/admin/cv/editor/publish', {
      method: 'POST',
      body: {
        locale: locale.value,
        projection: projection.value,
        previewId: previewId.value,
        baseRevision: baseRevision.value,
      },
    });
    status.value = result.cacheWarning ?? `Published revision ${result.revision}.`;
    allowLeave.value = true;
    await navigateTo('/admin/cv');
  } catch (error: unknown) {
    status.value = apiErrorMessage(error, 'Could not publish CV.');
  } finally {
    busy.value = false;
  }
}

onBeforeRouteLeave(() => {
  if (
    !allowLeave.value &&
    dirty.value &&
    !window.confirm('Leave without publishing your unsaved edits?')
  ) {
    return false;
  }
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
        <select :value="locale" @change="setLocale(($event.target as HTMLSelectElement).value)">
          <option value="en">English</option>
          <option value="ru">Русский</option>
          <option value="es">Español</option>
        </select>
      </label>
    </header>

    <p class="editor-hint">
      Edit entries and add or remove items directly below. Use the three-language Markdown importer
      to reorder entries or update the same structure across locales.
    </p>

    <section class="admin-card editor-section">
      <h2>Profile</h2>
      <div class="field-grid">
        <label>Name<input v-model="projection.name" @input="invalidatePreview" /></label>
        <label
          >Professional title<input v-model="projection.role" @input="invalidatePreview"
        /></label>
        <label class="field-wide"
          >LinkedIn headline<textarea v-model="projection.headline" @input="invalidatePreview" />
        </label>
        <AdminStringListEditor
          v-model="projection.headerLines"
          label="Location and availability"
          class="field-wide"
          @update:model-value="invalidatePreview"
        />
      </div>
    </section>

    <section class="admin-card editor-section">
      <h2>About</h2>
      <div v-for="(paragraph, index) in projection.about" :key="index" class="field-card">
        <h3>Paragraph {{ index + 1 }}</h3>
        <label
          >Text<textarea
            v-model="projection.about[index]"
            class="long-text"
            @input="invalidatePreview"
          />
        </label>
        <button
          type="button"
          @click="
            projection.about.splice(index, 1);
            invalidatePreview();
          "
        >
          Remove paragraph
        </button>
      </div>
      <button
        type="button"
        @click="
          projection.about.push('');
          invalidatePreview();
        "
      >
        Add paragraph
      </button>
    </section>

    <section class="admin-card editor-section">
      <h2>Experience</h2>
      <article v-for="(job, index) in projection.experience" :key="job.id" class="field-card">
        <h3>Employer {{ index + 1 }}</h3>
        <button
          type="button"
          @click="
            projection.experience.splice(index, 1);
            invalidatePreview();
          "
        >
          Remove employer
        </button>
        <div class="field-grid">
          <label>Company<input v-model="job.company" @input="invalidatePreview" /></label>
          <label>Job title<input v-model="job.title" @input="invalidatePreview" /></label>
          <label
            >Employment type<input v-model="job.employmentType" @input="invalidatePreview"
          /></label>
          <label>Location<input v-model="job.location" @input="invalidatePreview" /></label>
          <label>From<input v-model="job.start" @input="invalidatePreview" /></label>
          <label>To<input v-model="job.end" @input="invalidatePreview" /></label>
          <label
            >Industry or product<input v-model="job.domain" @input="invalidatePreview"
          /></label>
          <label class="field-wide"
            >Employer description<textarea
              v-model="job.description"
              class="long-text"
              @input="invalidatePreview"
            />
          </label>
        </div>

        <AdminStringListEditor
          v-model="job.technologies"
          label="Technologies"
          placeholder="Add a technology"
          @update:model-value="invalidatePreview"
        />

        <section v-for="(role, roleIndex) in job.roles" :key="role.id" class="nested-card">
          <h4>Position {{ roleIndex + 1 }}</h4>
          <button
            type="button"
            @click="
              job.roles.splice(roleIndex, 1);
              invalidatePreview();
            "
          >
            Remove position
          </button>
          <div class="field-grid">
            <label>Role title<input v-model="role.title" @input="invalidatePreview" /></label>
            <label>From<input v-model="role.start" @input="invalidatePreview" /></label>
            <label>To<input v-model="role.end" @input="invalidatePreview" /></label>
            <label class="field-wide"
              >Role description<textarea
                v-model="role.description"
                class="long-text"
                @input="invalidatePreview"
              />
            </label>
          </div>
          <div
            v-for="(achievement, achievementIndex) in role.achievements"
            :key="`${role.id}-achievement-${achievementIndex}`"
            class="list-row"
          >
            <label
              >Achievement {{ achievementIndex + 1
              }}<textarea
                v-model="role.achievements[achievementIndex]"
                @input="invalidatePreview"
              />
            </label>
            <button
              type="button"
              @click="
                role.achievements.splice(achievementIndex, 1);
                invalidatePreview();
              "
            >
              Remove achievement
            </button>
          </div>
          <button
            type="button"
            @click="
              role.achievements.push('');
              invalidatePreview();
            "
          >
            Add achievement
          </button>
        </section>
        <button
          type="button"
          @click="
            job.roles.push(newRole());
            invalidatePreview();
          "
        >
          Add position
        </button>
      </article>
      <button
        type="button"
        @click="
          projection.experience.push(newExperience());
          invalidatePreview();
        "
      >
        Add employer
      </button>
    </section>

    <section class="admin-card editor-section">
      <h2>Selected projects</h2>
      <article v-for="(project, index) in projection.projects" :key="project.id" class="field-card">
        <h3>Project {{ index + 1 }}</h3>
        <button
          type="button"
          @click="
            projection.projects.splice(index, 1);
            invalidatePreview();
          "
        >
          Remove project
        </button>
        <div class="field-grid">
          <label>Project name<input v-model="project.title" @input="invalidatePreview" /></label>
          <label
            >Short description<input v-model="project.tagline" @input="invalidatePreview"
          /></label>
          <label class="field-wide"
            >Description<textarea
              v-model="project.description"
              class="long-text"
              @input="invalidatePreview"
            />
          </label>
        </div>
        <AdminStringListEditor
          v-model="project.technologies"
          label="Technologies"
          placeholder="Add a technology"
          @update:model-value="invalidatePreview"
        />
        <div
          v-for="(link, itemIndex) in project.links"
          :key="`${project.id}-link-${itemIndex}`"
          class="nested-card"
        >
          <h4>Project link {{ itemIndex + 1 }}</h4>
          <button
            type="button"
            @click="
              project.links.splice(itemIndex, 1);
              invalidatePreview();
            "
          >
            Remove link
          </button>
          <div class="field-grid">
            <label>Link label<input v-model="link.label" @input="invalidatePreview" /></label>
            <label>URL<input v-model="link.url" type="url" @input="invalidatePreview" /></label>
          </div>
        </div>
        <button
          type="button"
          @click="
            project.links.push({ label: '', url: '' });
            invalidatePreview();
          "
        >
          Add link
        </button>
      </article>
      <button
        type="button"
        @click="
          projection.projects.push(newProject());
          invalidatePreview();
        "
      >
        Add project
      </button>
    </section>

    <section class="admin-card editor-section">
      <h2>Education</h2>
      <article v-for="(item, index) in projection.education" :key="item.id" class="field-card">
        <h3>Education {{ index + 1 }}</h3>
        <button
          type="button"
          @click="
            projection.education.splice(index, 1);
            invalidatePreview();
          "
        >
          Remove education
        </button>
        <div class="field-grid">
          <label>Institution<input v-model="item.institution" @input="invalidatePreview" /></label>
          <label
            >Program or field of study<input v-model="item.program" @input="invalidatePreview"
          /></label>
          <label>From<input v-model="item.start" @input="invalidatePreview" /></label>
          <label>To<input v-model="item.end" @input="invalidatePreview" /></label>
          <label class="field-wide"
            >Additional details<textarea v-model="item.details" @input="invalidatePreview" />
          </label>
        </div>
      </article>
      <button
        type="button"
        @click="
          projection.education.push(newEducation());
          invalidatePreview();
        "
      >
        Add education
      </button>
    </section>

    <section class="admin-card editor-section">
      <h2>Courses and certifications</h2>
      <article v-for="(item, index) in projection.certifications" :key="item.id" class="field-card">
        <h3>Course or certificate {{ index + 1 }}</h3>
        <button
          type="button"
          @click="
            projection.certifications.splice(index, 1);
            invalidatePreview();
          "
        >
          Remove course or certificate
        </button>
        <div class="field-grid">
          <label>Name<input v-model="item.name" @input="invalidatePreview" /></label>
          <label>Provider<input v-model="item.provider" @input="invalidatePreview" /></label>
          <label>Course hours<input v-model="item.workload" @input="invalidatePreview" /></label>
          <label>Date issued<input v-model="item.issued" @input="invalidatePreview" /></label>
          <label
            >Credential ID<input v-model="item.credentialId" @input="invalidatePreview"
          /></label>
          <label
            >Verification URL<input
              v-model="item.verificationUrl"
              type="url"
              @input="invalidatePreview"
          /></label>
        </div>
      </article>
      <button
        type="button"
        @click="
          projection.certifications.push(newCertification());
          invalidatePreview();
        "
      >
        Add course or certificate
      </button>
    </section>

    <section class="admin-card editor-section">
      <h2>Languages</h2>
      <div
        v-for="(item, index) in projection.languages"
        :key="item.id"
        class="field-card compact-card"
      >
        <h3>Language {{ index + 1 }}</h3>
        <button
          type="button"
          @click="
            projection.languages.splice(index, 1);
            invalidatePreview();
          "
        >
          Remove language
        </button>
        <div class="field-grid">
          <label>Language<input v-model="item.name" @input="invalidatePreview" /></label>
          <label>Proficiency<input v-model="item.proficiency" @input="invalidatePreview" /></label>
        </div>
      </div>
      <button
        type="button"
        @click="
          projection.languages.push(newLanguage());
          invalidatePreview();
        "
      >
        Add language
      </button>
    </section>

    <section class="admin-card editor-section">
      <h2>Skills</h2>
      <div class="field-card">
        <AdminStringListEditor
          v-model="projection.topSkills"
          label="Top skills"
          placeholder="Add a top skill"
          @update:model-value="invalidatePreview"
        />
      </div>
      <article v-for="(group, index) in projection.skillGroups" :key="group.id" class="field-card">
        <h3>Skill group {{ index + 1 }}</h3>
        <button
          type="button"
          @click="
            projection.skillGroups.splice(index, 1);
            invalidatePreview();
          "
        >
          Remove skill group
        </button>
        <label>Category<input v-model="group.category" @input="invalidatePreview" /></label>
        <AdminStringListEditor
          v-model="group.skills"
          label="Skills"
          placeholder="Add a skill"
          @update:model-value="invalidatePreview"
        />
      </article>
      <button
        type="button"
        @click="
          projection.skillGroups.push(newSkillGroup());
          invalidatePreview();
        "
      >
        Add skill group
      </button>
    </section>

    <section class="admin-card editor-section">
      <h2>Contact</h2>
      <article
        v-for="(contact, index) in projection.contacts"
        :key="contact.id"
        class="field-card compact-card"
      >
        <h3>Contact {{ index + 1 }}</h3>
        <button
          type="button"
          @click="
            projection.contacts.splice(index, 1);
            invalidatePreview();
          "
        >
          Remove contact
        </button>
        <div class="field-grid">
          <label>Label<input v-model="contact.label" @input="invalidatePreview" /></label>
          <label>Value<input v-model="contact.value" @input="invalidatePreview" /></label>
          <label class="field-wide"
            >Link URL<input v-model="contact.url" type="url" @input="invalidatePreview"
          /></label>
        </div>
      </article>
      <button
        type="button"
        @click="
          projection.contacts.push(newContact());
          invalidatePreview();
        "
      >
        Add contact
      </button>
    </section>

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

<style scoped>
.editor-heading {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 20px;
  margin: 20px 0;
}

.editor-heading h1,
.editor-section h2,
.field-card h3,
.nested-card h4 {
  margin-top: 0;
}

.language-picker {
  width: 170px;
  flex: 0 0 auto;
}

.editor-hint {
  margin: 18px 0;
  padding: 14px 17px;
  border: 1px solid #34464b;
  border-radius: 10px;
  color: #b8c8c2;
  background: #172228;
}

.editor-section {
  margin-top: 18px;
}

.field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.field-grid .field-wide {
  grid-column: 1 / -1;
}

.field-card {
  margin-top: 16px;
  padding: 20px;
  border: 1px solid #34464b;
  border-radius: 12px;
  background: #172228;
}

.field-card h3 {
  margin-bottom: 15px;
}

.field-card > label,
.list-row {
  display: block;
  margin-top: 14px;
}

.list-heading {
  margin-top: 18px;
  font-weight: 700;
}

.field-card > label:first-of-type {
  margin-top: 0;
}

.nested-card {
  margin-top: 18px;
  padding: 18px;
  border: 1px solid #31464c;
  border-radius: 10px;
  background: #111c21;
}

.nested-card h4 {
  margin-bottom: 14px;
}

.long-text {
  min-height: 120px;
}

.compact-card {
  padding: 16px;
}

.actions {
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

.actions .status {
  flex: 1 1 220px;
  margin: 0;
}

.preview-links {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  width: 100%;
}

@media (width <= 680px) {
  .editor-heading {
    align-items: flex-start;
    flex-direction: column;
  }

  .language-picker {
    width: 100%;
  }

  .field-grid {
    grid-template-columns: 1fr;
  }

  .field-grid .field-wide {
    grid-column: auto;
  }
}
</style>
