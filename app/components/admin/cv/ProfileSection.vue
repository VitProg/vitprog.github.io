<script setup lang="ts">
import type { CvLocaleProjection } from '~/types/content';

const name = defineModel<CvLocaleProjection['name']>('name', { required: true });
const role = defineModel<CvLocaleProjection['role']>('role', { required: true });
const headline = defineModel<CvLocaleProjection['headline']>('headline');
const headerLines = defineModel<CvLocaleProjection['headerLines']>('headerLines', {
  required: true,
});
</script>

<template>
  <section class="admin-card editor-section">
    <h2>Profile</h2>
    <div class="field-grid">
      <label>Name<input v-model="name" /></label>
      <label>Professional title<input v-model="role" /></label>
      <label class="field-wide">LinkedIn headline<textarea v-model="headline" /></label>
      <AdminStringListEditor
        v-model="headerLines"
        label="Location and availability"
        class="field-wide"
      />
    </div>
  </section>
</template>
