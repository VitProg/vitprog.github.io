<script setup lang="ts">
import ExperienceImageEditor from '~/components/admin/cv/ExperienceImageEditor.vue';
import { storeToRefs } from 'pinia';
import { useAdminRecommendationsStore } from '~/stores/admin-recommendations';
definePageMeta({ layout: 'admin', middleware: 'admin-auth' });
useSeoMeta({ title: 'Recommendations · Admin · Vikbite', robots: 'noindex, nofollow' });
const store = useAdminRecommendationsStore();
const { items, form, editing, busy, message } = storeToRefs(store);
await store.load();
function editRecommendation(item: Parameters<typeof store.startEdit>[0]) {
  store.startEdit(item);
  document.querySelector('form')?.scrollIntoView({ behavior: 'smooth' });
}
function save(event: Event) {
  event.preventDefault();
  void store.save();
}
</script>
<template>
  <main class="admin-main rec-admin">
    <h1>Recommendations</h1>
    <p>Manage text, original language, LinkedIn source, visibility and order.</p>
    <p v-if="message" class="status" role="status">{{ message }}</p>
    <form class="admin-card" @submit="save">
      <h2>{{ editing ? 'Edit recommendation' : 'Add recommendation' }}</h2>
      <ExperienceImageEditor v-model="form.avatarAssetId" label="Author avatar" />
      <label
        >Author LinkedIn profile URL<input
          v-model="form.authorProfileUrl"
          :required="Boolean(form.avatarAssetId)"
          type="url"
          placeholder="https://www.linkedin.com/in/..."
      /></label>
      <label
        >Working relationship (optional)<input
          v-model="form.relationship"
          maxlength="240"
          placeholder="Worked together on the same team"
      /></label>
      <label>Author name<input v-model="form.authorName" required maxlength="140" /></label>
      <label>Role and company (optional)<input v-model="form.authorRole" maxlength="240" /></label>
      <div class="rec-grid">
        <label
          >Original language<select v-model="form.locale">
            <option value="en">English</option>
            <option value="ru">Russian</option>
            <option value="es">Spanish</option>
          </select></label
        ><label>Date (optional)<input v-model="form.date" type="date" /></label>
      </div>
      <label
        >LinkedIn recommendation URL<input
          v-model="form.linkedinUrl"
          type="url"
          required
          placeholder="https://www.linkedin.com/..."
      /></label>
      <label
        >Recommendation text<textarea v-model="form.text" required rows="7" maxlength="15000" />
      </label>
      <div v-if="form.text" class="rec-preview">
        <h3>Preview</h3>
        <blockquote>{{ form.text }}</blockquote>
        <strong>{{ form.authorName || 'Author name' }}</strong>
      </div>
      <div class="rec-actions">
        <button class="primary" :disabled="busy" type="submit">
          {{ editing ? 'Save changes' : 'Add recommendation' }}</button><button
          v-if="editing"
          :disabled="busy"
          type="button"
          @click="store.cancelEdit()"
        >
          Cancel
        </button>
      </div>
    </form>
    <h2>All recommendations</h2>
    <ol class="rec-list">
      <li v-for="(item, index) in items" :key="item.id" class="admin-card">
        <div>
          <strong>{{ item.authorName }}</strong>
          <span class="muted"
            >({{ item.locale.toUpperCase() }}, {{ item.visible ? 'visible' : 'hidden' }})</span
          >
          <p v-if="item.authorRole">{{ item.authorRole }}</p>
          <blockquote>{{ item.text }}</blockquote>
          <a :href="item.linkedinUrl" target="_blank" rel="noopener noreferrer"
            >Open LinkedIn source ↗</a
          >
        </div>
        <div class="rec-actions">
          <button :disabled="busy || index === 0" @click="store.move(index, -1)">Move up</button
          ><button :disabled="busy || index === items.length - 1" @click="store.move(index, 1)">
            Move down</button
          ><button :disabled="busy" @click="editRecommendation(item)">Edit</button
          ><button :disabled="busy" @click="store.mutate(item, 'PATCH')">
            {{ item.visible ? 'Hide' : 'Show' }}</button
          ><button :disabled="busy" @click="store.mutate(item, 'DELETE')">Delete</button>
        </div>
      </li>
    </ol>
  </main>
</template>
<style scoped>
.rec-admin > form {
  margin-top: 24px;
}

.rec-admin form label {
  display: grid;
  gap: 7px;
  margin: 0 0 16px;
}

.rec-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.rec-preview {
  padding: 18px;
  border-radius: 9px;
  background: #10171c;
  white-space: pre-wrap;
}

.rec-list {
  padding: 0;
  list-style: none;
}

.rec-list li {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 20px;
}

.rec-list blockquote {
  margin: 12px 0;
  white-space: pre-wrap;
}

.rec-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin-top: 12px;
}

@media (width <= 700px) {
  .rec-grid {
    grid-template-columns: 1fr;
  }

  .rec-list li {
    flex-direction: column;
  }
}
</style>
