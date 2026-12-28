<script setup lang="ts">
import ImageInput from '~/components/admin/ImageInput.vue';
defineProps<{ busy: boolean; result: string }>();
const emit = defineEmits<{ upload: [file: File] }>();
</script>

<template>
  <section class="admin-card">
    <h2>Screenshot asset library</h2>
    <p>
      Upload raster screenshots (JPEG, PNG, WebP), max 8 MiB each. The returned ID can be used in a
      hero or gallery block. Images are stored as files on the server.
    </p>
    <ImageInput label="Screenshot image" :disabled="busy" @select="emit('upload', $event)" />
    <pre class="snippet">{{ result }}</pre>
  </section>
</template>

<style scoped>
.snippet {
  width: 100%;
  min-height: 78px;
  margin-top: 12px;
  padding: 12px;
  background: #10171c;
  color: #c5d2cd;
  white-space: pre-wrap;
}
</style>
