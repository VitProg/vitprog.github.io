<script setup lang="ts">
import type { CvLocaleProjection } from '~/types/content';
import { newContact } from '~/utils/cv-editor-factories';

const contacts = defineModel<CvLocaleProjection['contacts']>({ required: true });
</script>

<template>
  <section class="admin-card editor-section">
    <h2>Contact</h2>
    <article v-for="(contact, index) in contacts" :key="contact.id" class="field-card compact-card">
      <h3>Contact {{ index + 1 }}</h3>
      <button type="button" @click="contacts.splice(index, 1)">Remove contact</button>
      <div class="field-grid">
        <label>Label<input v-model="contact.label" /></label>
        <label>Value<input v-model="contact.value" /></label>
        <label class="field-wide">Link URL<input v-model="contact.url" type="url" /></label>
      </div>
    </article>
    <button type="button" @click="contacts.push(newContact())">Add contact</button>
  </section>
</template>
