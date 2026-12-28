<script setup lang="ts">
defineProps<{ rounded?: boolean }>();
</script>

<template>
  <span class="theme-icons" aria-hidden="true">
    <i data-icon="light">
      <svg
        :stroke-linecap="rounded ? 'round' : undefined"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2" />
      </svg>
    </i>
    <i data-icon="dark">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
        <path d="M20 15.5A9 9 0 0 1 8.5 4 9 9 0 1 0 20 15.5Z" />
      </svg>
    </i>
    <i data-icon="auto">
      <svg
        :stroke-linecap="rounded ? 'round' : undefined"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
      >
        <rect x="3" y="4" width="18" height="13" rx="2" />
        <path d="M8 21h8m-4-4v4" />
      </svg>
    </i>
  </span>
</template>
