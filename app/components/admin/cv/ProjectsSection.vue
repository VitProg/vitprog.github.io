<script setup lang="ts">
import type { CvLocaleProjection } from '~/types/content';
import { newProject } from '~/utils/cv-editor-factories';

const projects = defineModel<CvLocaleProjection['projects']>({ required: true });
</script>

<template>
  <section class="admin-card editor-section">
    <h2>Selected projects</h2>
    <article v-for="(project, index) in projects" :key="project.id" class="field-card">
      <h3>Project {{ index + 1 }}</h3>
      <button type="button" @click="projects.splice(index, 1)">Remove project</button>
      <div class="field-grid">
        <label>Project name<input v-model="project.title" /></label>
        <label>Short description<input v-model="project.tagline" /></label>
        <label class="field-wide"
          >Description<textarea v-model="project.description" class="long-text" />
        </label>
      </div>
      <AdminStringListEditor
        v-model="project.technologies"
        label="Technologies"
        placeholder="Add a technology"
      />
      <div
        v-for="(link, itemIndex) in project.links"
        :key="`${project.id}-link-${itemIndex}`"
        class="nested-card"
      >
        <h4>Project link {{ itemIndex + 1 }}</h4>
        <button type="button" @click="project.links.splice(itemIndex, 1)">Remove link</button>
        <div class="field-grid">
          <label>Link label<input v-model="link.label" /></label>
          <label>URL<input v-model="link.url" type="url" /></label>
        </div>
      </div>
      <button type="button" @click="project.links.push({ label: '', url: '' })">Add link</button>
    </article>
    <button type="button" @click="projects.push(newProject())">Add project</button>
  </section>
</template>
