<script setup lang="ts">
import type { PortfolioRevisionSummary } from '~/types/api';

defineProps<{ busy: boolean; revisions: PortfolioRevisionSummary[] }>();
const emit = defineEmits<{ restore: [revisionId: string] }>();
</script>

<template>
  <section class="admin-card">
    <h2>Revision history</h2>
    <p v-if="!revisions.length">No saved revisions yet.</p>
    <ul v-else class="revisions">
      <li v-for="revision in revisions" :key="revision.id">
        <time>{{ revision.createdAt }}</time> · {{ revision.actorEmail }}
        <button :disabled="busy" @click="emit('restore', revision.id)">Restore</button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.revisions li {
  margin: 12px 0;
}

.revisions button {
  margin-left: 10px;
}
</style>
