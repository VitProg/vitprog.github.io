<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin-auth' });
useSeoMeta({ title: 'New portfolio page · Vikbite Admin', robots: 'noindex, nofollow' });
const slug = ref('');
</script>
<template>
  <main class="admin-main">
    <NuxtLink to="/admin/portfolio">← Portfolio pages</NuxtLink>
    <section class="admin-card">
      <h1>Create a project page</h1>
      <p>
        The slug becomes a stable URL. Use lowercase letters, numbers, and hyphens; it cannot be
        changed after creation.
      </p>
      <form method="post" action="/api/admin/portfolio/create">
        <label for="slug">Slug</label
        ><input
          id="slug"
          v-model="slug"
          name="slug"
          required
          maxlength="80"
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          placeholder="project-name"
        /><button class="primary">Create draft</button>
      </form>
    </section>
  </main>
</template>
<style scoped>
.admin-card {
  max-width: 720px;
}

.admin-card button {
  margin-top: 16px;
}
</style>
