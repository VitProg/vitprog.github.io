<script setup lang="ts">
import ExperienceImageEditor from './ExperienceImageEditor.vue';
import type { CvLocaleProjection } from '~/types/content';
import { newCertification } from '~/utils/cv-editor-factories';

const certifications = defineModel<CvLocaleProjection['certifications']>({ required: true });
</script>

<template>
  <section class="admin-card editor-section">
    <h2>Courses and certifications</h2>
    <article v-for="(item, index) in certifications" :key="item.id" class="field-card">
      <h3>Course or certificate {{ index + 1 }}</h3>
      <button type="button" @click="certifications.splice(index, 1)">
        Remove course or certificate
      </button>
      <ExperienceImageEditor v-model="item.imageAssetId" label="Certificate image" />
      <div class="field-grid">
        <label>Name<input v-model="item.name" /></label>
        <label>Provider<input v-model="item.provider" /></label>
        <label>Course hours<input v-model="item.workload" /></label>
        <label>Date issued<input v-model="item.issued" /></label>
        <label>Credential ID<input v-model="item.credentialId" /></label>
        <label>Verification URL<input v-model="item.verificationUrl" type="url" /></label>
      </div>
    </article>
    <button type="button" @click="certifications.push(newCertification())">
      Add course or certificate
    </button>
  </section>
</template>
