<script setup lang="ts">
defineProps<{ busy: boolean; result: string }>();
const emit = defineEmits<{ upload: [event: Event] }>();
</script>

<template>
  <section class="admin-card">
    <h2>Screenshot asset library</h2>
    <p>
      Upload raster screenshots (JPEG, PNG, WebP), max 8 MiB each. The returned ID can be used in a
      hero or gallery block. Images are stored as files on the server.
    </p>
    <form class="upload" @submit.prevent="emit('upload', $event)">
      <input name="image" type="file" accept="image/jpeg,image/png,image/webp" required />
      <button :disabled="busy">Upload image</button>
    </form>
    <pre class="snippet">{{ result }}</pre>
  </section>
</template>

<style scoped>
.upload {
  display: flex;
  gap: 12px;
  align-items: center;
  flex-wrap: wrap;
}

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
