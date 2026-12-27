<script setup lang="ts">
const script = `(() => { let mode = 'auto'; try { mode = localStorage.getItem('vz-theme') || 'auto'; } catch {} if (!['light','dark','auto'].includes(mode)) mode = 'auto'; const root = document.documentElement; root.dataset.mode = mode; root.dataset.theme = mode === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : mode; })()`;
useHead({ script: [{ innerHTML: script, tagPosition: 'head' }] });
</script>
<template>
  <NuxtLayout><NuxtPage /></NuxtLayout>
</template>
