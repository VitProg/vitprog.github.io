<script setup lang="ts">
import type { PortfolioAssetResponse } from '~/types/api';
import { apiErrorMessage } from '~/utils/api-errors';
const assetId = defineModel<string>({ default: '' });
defineProps<{ label: string }>();
const uploading = ref(false);
const error = ref('');
async function upload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || uploading.value) {
    return;
  }
  uploading.value = true;
  error.value = '';
  try {
    const body = new FormData();
    body.set('image', file);
    const result = await $fetch<PortfolioAssetResponse>('/api/admin/portfolio/assets', {
      method: 'POST',
      body,
    });
    assetId.value = result.id;
  } catch (reason) {
    error.value = apiErrorMessage(reason, 'Image upload failed.');
  } finally {
    uploading.value = false;
    input.value = '';
  }
}
</script>
<template>
  <div class="experience-image-editor">
    <label
      >{{ label
      }}<input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        :disabled="uploading"
        @change="upload"
    /></label>
    <p v-if="uploading" role="status">Uploading…</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-if="assetId">
      <img :src="`/cv-assets/${assetId}`" :alt="label" width="120" height="80" />
      <button type="button" @click="assetId = ''">Remove image</button>
    </template>
  </div>
</template>
<style scoped>
.experience-image-editor img {
  display: block;
  object-fit: contain;
  margin: 8px 0;
}
</style>
