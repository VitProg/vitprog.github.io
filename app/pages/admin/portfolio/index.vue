<script setup lang="ts">
import type { AdminPortfolioListResponse } from '~/types/api';
definePageMeta({ layout: 'admin', middleware: 'admin-auth' });
useSeoMeta({ title: 'Portfolio pages · Vikbite Admin', robots: 'noindex, nofollow' });
const requestFetch = useRequestFetch();
const { data } = await useAsyncData('admin-portfolio', () =>
  requestFetch<AdminPortfolioListResponse>('/api/admin/portfolio'),
);
const slug = ref('');
</script>
<template>
  <main class="admin-main">
    <NuxtLink to="/admin">← Admin home</NuxtLink>
    <div class="portfolio-bar">
      <div>
        <h1>Portfolio pages</h1>
        <p>
          Create project pages from structured JSON blocks. Published pages render on the server.
        </p>
      </div>
    </div>
    <section class="admin-card">
      <form class="create-form" method="post" action="/api/admin/portfolio/create">
        <label
          >New project slug<input
            v-model="slug"
            name="slug"
            required
            maxlength="80"
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            placeholder="project-name" /></label
        ><button class="primary">Create page</button>
      </form>
    </section>
    <p v-if="!data?.pages?.length" class="admin-card">No project pages yet.</p>
    <article v-for="page in data?.pages ?? []" :key="page.id" class="admin-card portfolio-row">
      <div>
        <span class="badge" :class="{ published: page.published }">{{
          page.published ? 'Published' : 'Draft'
        }}</span>
        <h2>{{ page.title }}</h2>
        <p class="muted">
          /{{ page.slug }}/ · EN/RU/ES:
          {{ page.locales.map((x) => x.toUpperCase()).join(', ') || 'none' }} · revision
          {{ page.revision }}
        </p>
        <p>{{ page.description }}</p>
        <NuxtLink :to="`/admin/portfolio/${page.id}`">Edit blocks and locales →</NuxtLink
        ><span v-if="page.published && page.locales.includes('en')">
          ·
          <NuxtLink :to="`/portfolio/${page.slug}/`" target="_blank"
            >Open public page</NuxtLink
          ></span
        >
      </div>
    </article>
  </main>
</template>
<style scoped>
.create-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: 16px;
}

.create-form label {
  margin: 0;
}

.portfolio-row h2 {
  margin: 10px 0 4px;
}

.badge {
  display: inline-block;
  padding: 4px 9px;
  border-radius: 99px;
  background: #26353b;
  font-size: 0.8rem;
}

.badge.published {
  color: #8ce1ba;
  background: #16372e;
}

@media (width <= 560px) {
  .create-form {
    grid-template-columns: 1fr;
  }
}
</style>
