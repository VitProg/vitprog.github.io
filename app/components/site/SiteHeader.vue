<script setup lang="ts">
import SiteHeaderSettings from './SiteHeaderSettings.vue';
import SiteNavigation from './SiteNavigation.vue';

const navigation = useSiteNavigation();
const { labels, localeRoot } = navigation;
</script>

<template>
  <a class="skip" href="#main">{{ labels.skip }}</a>
  <header class="top">
    <div class="top-inner">
      <NuxtLink class="brand" :to="localeRoot"
        ><img class="mark" src="/favicon.svg" alt="" width="35" height="35" /><span
          >Viktor Zhokhov</span
        ></NuxtLink
      >
      <SiteNavigation :navigation="navigation" />
      <SiteHeaderSettings :navigation="navigation" />
    </div>
  </header>
</template>
