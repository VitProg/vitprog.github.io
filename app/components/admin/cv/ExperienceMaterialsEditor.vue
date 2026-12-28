<script setup lang="ts">
import type { CvExperienceMaterial } from '~/types/content';
import ExperienceImageEditor from './ExperienceImageEditor.vue';
const items = defineModel<CvExperienceMaterial[]>({ default: () => [] });
function add() {
  items.value = [
    ...items.value,
    { id: crypto.randomUUID(), assetId: '', title: '', caption: '', url: '' },
  ];
}
</script>
<template>
  <div class="experience-material-editor">
    <h4>Portfolio materials</h4>
    <article v-for="(item, index) in items" :key="item.id" class="nested-card">
      <label>Title<input v-model="item.title" /></label>
      <label>Caption<textarea v-model="item.caption" /></label>
      <label
        >Project or website link<input
          v-model="item.url"
          placeholder="/portfolio/project-name/ or https://…"
      /></label>
      <ExperienceImageEditor v-model="item.assetId" label="Material image" />
      <button type="button" @click="items = items.filter((_, i) => i !== index)">
        Remove material
      </button>
    </article>
    <button type="button" :disabled="items.length >= 20" @click="add">Add material</button>
  </div>
</template>
