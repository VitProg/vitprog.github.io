<script setup lang="ts">
const props = defineProps<{ navigation: ReturnType<typeof useSiteNavigation> }>();
const { labels, localeRoot } = props.navigation;
</script>
<template>
  <nav class="desktop-nav" :aria-label="labels.nav">
    <NuxtLink :to="`${localeRoot}#about`">{{ labels.about }}</NuxtLink><NuxtLink
      :to="`${localeRoot}#experience`"
      >{{ labels.experience }}</NuxtLink
    ><NuxtLink :to="`${localeRoot}#projects`">{{ labels.projects }}</NuxtLink
    ><NuxtLink :to="`${localeRoot}portfolio/`">{{ labels.portfolio }}</NuxtLink
    ><NuxtLink :to="`${localeRoot}#skills`">{{ labels.skills }}</NuxtLink
    ><NuxtLink :to="`${localeRoot}#contact`">{{ labels.contact }}</NuxtLink>
  </nav>
  <nav class="mobile-nav" :aria-label="labels.nav">
    <NuxtLink :to="localeRoot">{{ labels.home }}</NuxtLink>
    <NuxtLink :to="`${localeRoot}portfolio/`">{{ labels.portfolio }}</NuxtLink>
  </nav>
</template>
