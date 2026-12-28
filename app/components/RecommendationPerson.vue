<script setup lang="ts">
defineProps<{
  name: string;
  assetId?: string;
  profileUrl?: string;
  relationship?: string;
  detailsClass?: string;
}>();
</script>
<template>
  <div class="recommendation-person">
    <component
      :is="profileUrl ? 'a' : 'span'"
      v-if="assetId"
      :href="profileUrl || undefined"
      :target="profileUrl ? '_blank' : undefined"
      rel="noopener noreferrer"
      :aria-label="profileUrl ? `${name} on LinkedIn` : undefined"
    >
      <img
        class="recommendation-avatar"
        :src="`/cv-assets/${assetId}`"
        :alt="name"
        width="56"
        height="56"
        loading="lazy"
      />
    </component>
    <div :class="detailsClass">
      <slot /><span v-if="relationship" class="recommendation-relationship">{{
        relationship
      }}</span>
    </div>
  </div>
</template>
<style scoped>
.recommendation-person {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.recommendation-avatar {
  display: block;
  width: 56px;
  height: 56px;
  flex-shrink: 0;
  object-fit: cover;
  border-radius: 50%;
}

.recommendation-relationship {
  display: block;
  color: var(--muted);
  font-size: 0.9rem;
}
</style>
