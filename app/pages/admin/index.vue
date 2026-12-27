<script setup lang="ts">
import type { AdminDashboardResponse } from '~/types/api';
definePageMeta({ layout: 'admin', middleware: 'admin-auth' });
useSeoMeta({ title: 'Admin · Vikbite', robots: 'noindex, nofollow' });
const requestFetch = useRequestFetch();
const { data, error } = await useAsyncData('admin-dashboard', () =>
  requestFetch<AdminDashboardResponse>('/api/admin/cv'),
);
</script>
<template>
  <main class="admin-main">
    <h1>Content admin</h1>
    <p class="muted">Manage published CV, portfolio pages and recommendations.</p>
    <p v-if="error" class="status">{{ error.message }}</p>
    <section class="admin-card">
      <h2>CV</h2>
      <p class="status">
        Published document revision {{ data?.document?.revision ?? '—'
        }}<template v-if="data?.document?.updatedAt">
          · Updated {{ data.document.updatedAt }}</template
        >
      </p>
      <p>
        <NuxtLink to="/admin/cv"
          >Open CV editor: edit fields, import Markdown, preview, publish and restore revisions
          →</NuxtLink
        >
      </p>
      <ul>
        <li v-for="locale in ['en', 'ru', 'es']" :key="locale">
          <NuxtLink :to="locale === 'en' ? '/' : `/${locale}/`"
            >{{ locale.toUpperCase() }} public CV</NuxtLink
          >
        </li>
      </ul>
    </section>
    <section class="admin-card">
      <h2>Portfolio and recommendations</h2>
      <p><NuxtLink to="/admin/portfolio">Manage portfolio pages →</NuxtLink></p>
      <p><NuxtLink to="/admin/recommendations">Manage recommendations →</NuxtLink></p>
    </section>
  </main>
</template>
