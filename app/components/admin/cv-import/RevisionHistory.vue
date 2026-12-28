<script setup lang="ts">
import type { AdminCvRevision, CvActionResponse } from '~/types/api';
import { apiErrorMessage } from '~/utils/api-errors';

const props = defineProps<{ revisions?: AdminCvRevision[]; busy: boolean }>();
const emit = defineEmits<{
  busy: [value: boolean];
  status: [message: string];
  published: [];
}>();

async function restore(revisionId: string) {
  if (props.busy) {
    return;
  }
  if (
    !window.confirm(
      'Restore this CV revision? The current published CV will be saved as a new revision.',
    )
  ) {
    return;
  }
  emit('busy', true);
  emit('status', 'Restoring revision…');
  try {
    const result = await $fetch<CvActionResponse>('/api/admin/cv/restore', {
      method: 'POST',
      body: new URLSearchParams({ revisionId }),
    });
    emit('status', `Restored as revision ${result.revision}.`);
    emit('published');
  } catch (error: unknown) {
    emit('status', apiErrorMessage(error, 'Could not restore this revision.'));
  } finally {
    emit('busy', false);
  }
}
</script>

<template>
  <section class="admin-card">
    <h2>Recent revisions</h2>
    <p v-if="!revisions?.length" class="muted">No published revisions yet.</p>
    <ul class="revision-list">
      <li v-for="revision in revisions ?? []" :key="revision.id">
        <div>
          <strong>{{ revision.createdAt }}</strong>
          <div class="muted">{{ revision.actorEmail ?? 'System' }}</div>
        </div>
        <button :disabled="busy" @click="restore(revision.id)">Restore revision</button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.revision-list {
  padding: 0;
  list-style: none;
}

.revision-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 0;
  border-top: 1px solid #33444a;
}

@media (width <= 520px) {
  .revision-list li {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
