<script setup lang="ts">
import type { AdminIdentityResponse } from '~/types/api';
import { useAdminCvEditorStore } from '~/stores/admin-cv-editor';
useResponseHeader('Cache-Control').value = 'no-store';
const requestFetch = useRequestFetch();
const { data: identity } = await useAsyncData('admin-identity', () =>
  requestFetch<AdminIdentityResponse>('/api/admin/auth/session'),
);
const route = useRoute();
const links = [
  { to: '/admin', label: 'Dashboard', key: 'home' },
  { to: '/admin/cv', label: 'CV', key: 'cv' },
  { to: '/admin/recommendations', label: 'Recommendations', key: 'recommendations' },
  { to: '/admin/portfolio', label: 'Portfolio', key: 'portfolio' },
];
const active = computed(() =>
  route.path.startsWith('/admin/cv')
    ? 'cv'
    : route.path.startsWith('/admin/recommendations')
      ? 'recommendations'
      : route.path.startsWith('/admin/portfolio')
        ? 'portfolio'
        : 'home',
);

const editor = useAdminCvEditorStore();
const logoutError = ref('');
async function logout() {
  if (editor.locked || !editor.confirmDiscard('Discard your unsaved CV edits and sign out?')) {
    return;
  }
  editor.signingOut = true;
  logoutError.value = '';
  try {
    await $fetch('/api/admin/auth/logout', { method: 'POST' });
    editor.clear();
    await navigateTo('/admin/login');
  } catch {
    logoutError.value = 'Could not sign out. Please try again.';
  } finally {
    editor.signingOut = false;
  }
}
</script>

<template>
  <div class="admin-shell">
    <header class="admin-header">
      <NuxtLink class="brand" to="/admin">Vikbite <span>Admin</span></NuxtLink>
      <nav aria-label="Admin navigation">
        <NuxtLink
          v-for="link in links"
          :key="link.key"
          :to="link.to"
          :aria-current="active === link.key ? 'page' : undefined"
          >{{ link.label }}</NuxtLink
        >
      </nav>
      <div class="account">
        <span class="email">{{ identity?.email }}</span><button
          :disabled="editor.locked"
          type="button"
          @click="logout"
        >
          Sign out
        </button>
      </div>
    </header>
    <p v-if="logoutError" role="alert">{{ logoutError }}</p>
    <slot />
  </div>
</template>

<style>
.admin-shell {
  min-height: 100vh;
  background: #10171c;
  color: #e7f0eb;
  color-scheme: dark;
  font:
    15px/1.5 Inter,
    ui-sans-serif,
    system-ui,
    sans-serif;
}

.admin-shell * {
  box-sizing: border-box;
}

:where(.admin-shell) .admin-header {
  position: relative;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 28px;
  min-height: 72px;
  padding: 12px max(20px, calc((100vw - 1180px) / 2));
  border-bottom: 1px solid #33444a;
  background: #1b272d;
}

:where(.admin-shell) .admin-header a {
  color: inherit;
  text-decoration: none;
}

:where(.admin-shell) .brand {
  flex: 0 0 auto;
  font-size: 17px;
  font-weight: 750;
  letter-spacing: -0.03em;
}

:where(.admin-shell) .brand span {
  margin-left: 5px;
  color: #9aafa8;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0;
}

:where(.admin-shell) .admin-header nav {
  display: flex;
  align-items: center;
  gap: 4px;
}

:where(.admin-shell) .admin-header nav a {
  padding: 9px 11px;
  border-radius: 7px;
  color: #b7c8c1;
  white-space: nowrap;
}

:where(.admin-shell) .admin-header nav a:hover,
:where(.admin-shell) .admin-header nav a[aria-current='page'] {
  background: #26373d;
  color: #e7f0eb;
}

:where(.admin-shell) .admin-header nav a[aria-current='page'] {
  box-shadow: inset 0 -2px #79d8c5;
}

:where(.admin-shell) .account {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-left: auto;
}

:where(.admin-shell) .email {
  max-width: 230px;
  overflow: hidden;
  color: #9fb2ab;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.admin-shell button,
.admin-shell .button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 40px;
  padding: 0 14px;
  border: 1px solid #52676b;
  border-radius: 8px;
  background: #1b272d;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.admin-shell button:hover,
.admin-shell .button:hover {
  border-color: #79d8c5;
  background: #26373d;
}

.admin-shell a:focus-visible,
.admin-shell button:focus-visible,
.admin-shell input:focus-visible,
.admin-shell textarea:focus-visible,
.admin-shell select:focus-visible {
  outline: 3px solid #79d8c5;
  outline-offset: 3px;
}

:where(.admin-shell) .admin-main {
  width: min(calc(100% - 40px), 1060px);
  margin: 42px auto 80px;
}

:where(.admin-shell) .admin-main h1 {
  margin: 0 0 8px;
  font-size: clamp(2rem, 5vw, 3rem);
  letter-spacing: -0.04em;
}

:where(.admin-shell) .admin-main h2 {
  margin: 0 0 14px;
  font-size: 1.25rem;
}

:where(.admin-shell) .admin-main h3 {
  margin: 0 0 10px;
}

:where(.admin-shell) .admin-main p,
:where(.admin-shell) .muted {
  color: #aabcb5;
  line-height: 1.5;
}

:where(.admin-shell) .admin-card {
  margin-top: 24px;
  padding: 24px;
  border: 1px solid #33444a;
  border-radius: 14px;
  background: #1b272d;
}

:where(.admin-shell) .admin-main label {
  display: block;
  margin: 14px 0 7px;
  font-size: 0.9rem;
  font-weight: 650;
}

:where(.admin-shell) .admin-main input:not([type='file']),
:where(.admin-shell) .admin-main textarea,
:where(.admin-shell) .admin-main select {
  width: 100%;
  min-width: 0;
  padding: 11px 12px;
  border: 1px solid #40535a;
  border-radius: 8px;
  background: #111b20;
  color: #e7f0eb;
  font: inherit;
}

:where(.admin-shell) .admin-main textarea {
  min-height: 100px;
  resize: vertical;
  line-height: 1.5;
}

:where(.admin-shell) .admin-main input[type='file'] {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: 6px;
  border: 1px solid #40535a;
  border-radius: 8px;
  margin: 7px 0 10px;
  background: #111b20;
  color: #aabcb5;
  font: inherit;
  font-weight: 400;
}

:where(.admin-shell) .admin-main input[type='file']::file-selector-button {
  padding: 9px 13px;
  border: 1px solid #52676b;
  border-radius: 6px;
  margin-right: 12px;
  background: #26373d;
  color: #e7f0eb;
  font: inherit;
  cursor: pointer;
}

:where(.admin-shell) .admin-main input[type='file']:not(:disabled)::file-selector-button:hover {
  border-color: #79d8c5;
  background: #30474a;
}

:where(.admin-shell) .admin-main input[type='file']:disabled {
  opacity: 0.6;
}

:where(.admin-shell) .admin-main input[type='file']:disabled::file-selector-button {
  cursor: not-allowed;
}

:where(.admin-shell) .admin-main .primary {
  border-color: #145144;
  background: #145144;
  color: white;
}

:where(.admin-shell) .status {
  min-height: 1.5em;
  color: #aabcb5;
}

:where(.admin-shell) .admin-main a {
  color: #79d8c5;
}

@media (width <= 760px) {
  :where(.admin-shell) .admin-header {
    flex-wrap: wrap;
    gap: 8px 18px;
    padding: 12px 18px;
  }

  :where(.admin-shell) .admin-header nav {
    order: 3;
    width: 100%;
    overflow-x: auto;
  }

  :where(.admin-shell) .account {
    gap: 8px;
  }

  :where(.admin-shell) .email {
    max-width: 130px;
  }
}

@media (width <= 520px) {
  :where(.admin-shell) .admin-main {
    width: min(calc(100% - 28px), 1060px);
    margin-top: 30px;
  }

  :where(.admin-shell) .admin-card {
    padding: 18px;
  }
}
</style>
