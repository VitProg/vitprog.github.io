<script setup lang="ts">
import type { CvExperienceMaterial } from '~/types/content';
defineProps<{ items?: CvExperienceMaterial[] }>();
</script>
<template>
  <ul v-if="items?.length" class="experience-materials">
    <li v-for="item in items" :key="item.id">
      <div class="experience-material">
        <ImageLightbox
          v-if="item.assetId"
          variant="material"
          :src="`/cv-assets/${item.assetId}`"
          :alt="item.title"
          :caption="item.caption"
          width="240"
          height="140"
        />
        <a v-if="item.url" :href="item.url" target="_blank" rel="noopener noreferrer"
          ><strong>{{ item.title }}</strong> ↗</a
        >
        <strong v-else>{{ item.title }}</strong>
        <span v-if="item.caption">{{ item.caption }}</span>
      </div>
    </li>
  </ul>
</template>
<style scoped>
.experience-materials {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  list-style: none;
  padding: 8px 0;
  margin: 12px 0;
}

.experience-materials li {
  flex: 0 0 240px;
  min-width: 0;
}

.experience-material {
  display: flex;
  flex-direction: column;
  gap: 6px;
  height: 100%;
  overflow: hidden;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 12px;
  text-decoration: none;
}

.experience-material span {
  color: var(--muted);
  font-size: 0.9rem;
}
</style>
