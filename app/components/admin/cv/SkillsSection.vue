<script setup lang="ts">
import type { CvLocaleProjection } from '~/types/content';
import { newSkillGroup } from '~/utils/cv-editor-factories';

const topSkills = defineModel<CvLocaleProjection['topSkills']>('topSkills', { required: true });
const skillGroups = defineModel<CvLocaleProjection['skillGroups']>('skillGroups', {
  required: true,
});
</script>

<template>
  <section class="admin-card editor-section">
    <h2>Skills</h2>
    <div class="field-card">
      <AdminStringListEditor v-model="topSkills" label="Top skills" placeholder="Add a top skill" />
    </div>
    <article v-for="(group, index) in skillGroups" :key="group.id" class="field-card">
      <h3>Skill group {{ index + 1 }}</h3>
      <button type="button" @click="skillGroups.splice(index, 1)">Remove skill group</button>
      <label>Category<input v-model="group.category" /></label>
      <AdminStringListEditor v-model="group.skills" label="Skills" placeholder="Add a skill" />
    </article>
    <button type="button" @click="skillGroups.push(newSkillGroup())">Add skill group</button>
  </section>
</template>
