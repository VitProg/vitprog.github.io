<script setup lang="ts">
import { apiErrorMessage } from '~/utils/api-errors';
definePageMeta({ layout: false, middleware: 'admin-auth' });
useResponseHeader('Cache-Control').value = 'no-store';
useSeoMeta({ title: 'Admin sign in · Vikbite', robots: 'noindex, nofollow' });
const route = useRoute();
const requestFetch = useRequestFetch();
try {
  await requestFetch('/api/admin/auth/session');
  await navigateTo('/admin');
} catch {
  /* signed out */
}
const email = ref('');
const code = ref('');
const stage = ref<'email' | 'code'>('email');
const busy = ref(false);
const status = ref('');
async function requestCode() {
  busy.value = true;
  status.value = 'Sending code…';
  try {
    const result = await $fetch<{ message: string }>('/api/admin/auth/request-code', {
      method: 'POST',
      body: new URLSearchParams({ email: email.value }),
    });
    stage.value = 'code';
    status.value = result.message;
  } catch (error: unknown) {
    status.value = apiErrorMessage(error, 'Could not request a code.');
  } finally {
    busy.value = false;
  }
}
async function verifyCode() {
  busy.value = true;
  status.value = 'Checking code…';
  try {
    await $fetch('/api/admin/auth/verify-code', {
      method: 'POST',
      body: new URLSearchParams({ email: email.value, code: code.value }),
    });
    const next =
      typeof route.query.next === 'string' &&
      route.query.next.startsWith('/admin/') &&
      !route.query.next.startsWith('//')
        ? route.query.next
        : '/admin';
    await navigateTo(next);
  } catch (error: unknown) {
    status.value = apiErrorMessage(error, 'Could not sign in.');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <main class="login-wrap">
    <section class="login-card">
      <NuxtLink class="brand" to="/">Vikbite <span>Admin</span></NuxtLink>
      <h1>Admin sign in</h1>
      <p>Enter your email and we’ll send you a one-time sign-in code.</p>
      <form v-if="stage === 'email'" @submit.prevent="requestCode">
        <label for="email">Email address</label
        ><input
          id="email"
          v-model="email"
          type="email"
          autocomplete="email"
          maxlength="254"
          required
        />
        <button class="primary" :disabled="busy">Send sign-in code</button>
      </form>
      <form v-else @submit.prevent="verifyCode">
        <label for="code">Six-digit code</label
        ><input
          id="code"
          v-model="code"
          type="text"
          inputmode="numeric"
          autocomplete="one-time-code"
          pattern="[0-9]{6}"
          minlength="6"
          maxlength="6"
          required
        />
        <button class="primary" :disabled="busy">Sign in</button>
      </form>
      <p class="status" role="status" aria-live="polite">{{ status }}</p>
      <NuxtLink to="/">Back to Vikbite</NuxtLink>
    </section>
  </main>
</template>

<style scoped>
:global(body) {
  margin: 0;
}

.login-wrap {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  background: #10171c;
  color: #e7f0eb;
  color-scheme: dark;
  font:
    15px/1.5 Inter,
    ui-sans-serif,
    system-ui,
    sans-serif;
}

.login-card {
  width: min(100%, 420px);
  padding: 36px;
  border: 1px solid #33444a;
  border-radius: 18px;
  background: #1b272d;
}

.brand {
  display: block;
  margin-bottom: 26px;
  color: inherit;
  text-decoration: none;
  font-weight: 750;
}

.brand span {
  color: #9aafa8;
  font-size: 0.85em;
}

.login-card h1 {
  margin: 0 0 8px;
  font-size: 1.65rem;
  letter-spacing: -0.03em;
}

.login-card p {
  color: #aabcb5;
}

.login-card label {
  display: block;
  margin: 24px 0 8px;
  font-weight: 600;
}

.login-card input {
  width: 100%;
  min-height: 48px;
  padding: 12px 14px;
  border: 1px solid #52676b;
  border-radius: 9px;
  background: #111b20;
  color: inherit;
  font: inherit;
}

.login-card button {
  min-height: 48px;
  width: 100%;
  margin-top: 16px;
  border: 0;
  border-radius: 9px;
  background: #145144;
  color: white;
  font: inherit;
  font-weight: 650;
  cursor: pointer;
}

.login-card a:last-child {
  display: inline-block;
  margin-top: 12px;
  color: inherit;
}

@media (width <= 480px) {
  .login-card {
    padding: 28px 22px;
  }
}
</style>
