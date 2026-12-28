<script setup lang="ts">
import ExperienceImageEditor from './ExperienceImageEditor.vue';
import ExperienceMaterialsEditor from './ExperienceMaterialsEditor.vue';
import type { CvLocaleProjection } from '~/types/content';
import { newRole, newExperience } from '~/utils/cv-editor-factories';

const experience = defineModel<CvLocaleProjection['experience']>({ required: true });
</script>

<template>
  <section class="admin-card editor-section">
    <h2>Experience</h2>
    <article v-for="(job, index) in experience" :key="job.id" class="field-card">
      <h3>Employer {{ index + 1 }}</h3>
      <button type="button" @click="experience.splice(index, 1)">Remove employer</button>
      <div class="field-grid">
        <label>Company<input v-model="job.company" /></label>
        <label>Job title<input v-model="job.title" /></label>
        <label>Employment type<input v-model="job.employmentType" /></label>
        <label>Location<input v-model="job.location" /></label>
        <label>From<input v-model="job.start" /></label>
        <label>To<input v-model="job.end" /></label>
        <label>Industry or product<input v-model="job.domain" /></label>
        <label class="field-wide"
          >Employer description<textarea v-model="job.description" class="long-text" />
        </label>
      </div>

      <ExperienceImageEditor v-model="job.logoAssetId" label="Company logo" />
      <ExperienceMaterialsEditor v-model="job.materials" />
      <AdminStringListEditor
        v-model="job.technologies"
        label="Technologies"
        placeholder="Add a technology"
      />

      <section v-for="(role, roleIndex) in job.roles" :key="role.id" class="nested-card">
        <h4>Position {{ roleIndex + 1 }}</h4>
        <button type="button" @click="job.roles.splice(roleIndex, 1)">Remove position</button>
        <div class="field-grid">
          <label>Role title<input v-model="role.title" /></label>
          <label>From<input v-model="role.start" /></label>
          <label>To<input v-model="role.end" /></label>
          <label class="field-wide"
            >Role description<textarea v-model="role.description" class="long-text" />
          </label>
        </div>
        <div
          v-for="(achievement, achievementIndex) in role.achievements"
          :key="`${role.id}-achievement-${achievementIndex}`"
          class="list-row"
        >
          <label
            >Achievement {{ achievementIndex + 1
            }}<textarea v-model="role.achievements[achievementIndex]" />
          </label>
          <button type="button" @click="role.achievements.splice(achievementIndex, 1)">
            Remove achievement
          </button>
        </div>
        <button type="button" @click="role.achievements.push('')">Add achievement</button>
        <ExperienceMaterialsEditor v-model="role.materials" />
      </section>
      <button type="button" @click="job.roles.push(newRole())">Add position</button>
    </article>
    <button type="button" @click="experience.push(newExperience())">Add employer</button>
  </section>
</template>
