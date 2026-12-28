<script setup lang="ts">
import SiteHeader from '~/components/site/SiteHeader.vue';
</script>

<template>
  <div class="site-layout">
    <SiteHeader />
    <slot />
    <footer>Viktor Zhokhov · Professional portfolio</footer>
  </div>
</template>
