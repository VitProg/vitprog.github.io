<script setup lang="ts">
import type { CvLocaleProjection } from '~/types/content';
import { newLanguage } from '~/utils/cv-editor-factories';

const languages = defineModel<CvLocaleProjection['languages']>({ required: true });
</script>

<template>
  <section class="admin-card editor-section">
    <h2>Languages</h2>
    <div v-for="(item, index) in languages" :key="item.id" class="field-card compact-card">
      <h3>Language {{ index + 1 }}</h3>
      <button type="button" @click="languages.splice(index, 1)">Remove language</button>
      <div class="field-grid">
        <label>Language<input v-model="item.name" /></label>
        <label>Proficiency<input v-model="item.proficiency" /></label>
      </div>
    </div>
    <button type="button" @click="languages.push(newLanguage())">Add language</button>
  </section>
</template>
