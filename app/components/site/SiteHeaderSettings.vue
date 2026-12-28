<script setup lang="ts">
import SiteLanguageControl from './SiteLanguageControl.vue';
import SiteThemeControl from './SiteThemeControl.vue';

defineProps<{ navigation: ReturnType<typeof useSiteNavigation> }>();
const pickers = useSitePickers();
</script>

<template>
  <div class="settings">
    <SiteLanguageControl :navigation="navigation" :pickers="pickers" />
    <SiteThemeControl :navigation="navigation" :pickers="pickers" />
  </div>
</template>
