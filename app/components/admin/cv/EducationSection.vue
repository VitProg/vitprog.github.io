<script setup lang="ts">
import type { CvLocaleProjection } from '~/types/content';
import { newEducation } from '~/utils/cv-editor-factories';

const education = defineModel<CvLocaleProjection['education']>({ required: true });
</script>

<template>
  <section class="admin-card editor-section">
    <h2>Education</h2>
    <article v-for="(item, index) in education" :key="item.id" class="field-card">
      <h3>Education {{ index + 1 }}</h3>
      <button type="button" @click="education.splice(index, 1)">Remove education</button>
      <div class="field-grid">
        <label>Institution<input v-model="item.institution" /></label>
        <label>Program or field of study<input v-model="item.program" /></label>
        <label>From<input v-model="item.start" /></label>
        <label>To<input v-model="item.end" /></label>
        <label class="field-wide">Additional details<textarea v-model="item.details" /></label>
      </div>
    </article>
    <button type="button" @click="education.push(newEducation())">Add education</button>
  </section>
</template>
