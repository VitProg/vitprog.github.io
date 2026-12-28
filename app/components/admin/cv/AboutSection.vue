<script setup lang="ts">
import type { CvLocaleProjection } from '~/types/content';

const about = defineModel<CvLocaleProjection['about']>({ required: true });
</script>

<template>
  <section class="admin-card editor-section">
    <h2>About</h2>
    <div v-for="(paragraph, index) in about" :key="index" class="field-card">
      <h3>Paragraph {{ index + 1 }}</h3>
      <label>Text<textarea v-model="about[index]" class="long-text" /></label>
      <button type="button" @click="about.splice(index, 1)">Remove paragraph</button>
    </div>
    <button type="button" @click="about.push('')">Add paragraph</button>
  </section>
</template>
