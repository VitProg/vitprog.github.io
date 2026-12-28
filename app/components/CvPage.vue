<script setup lang="ts">
import type { CvLocaleProjection, Locale } from '~/types/content';

const { locale } = defineProps<{ locale: Locale }>();
const unavailable = {
  en: 'CV is unavailable',
  ru: 'Резюме недоступно',
  es: 'El CV no está disponible',
};
const { siteUrl, homeUrl } = usePublicUrls();

const { data: cv, error } = await useFetch<CvLocaleProjection>('/api/public/cv', {
  query: { locale },
});
if (error.value || !cv.value) {
  throw createError({ statusCode: 404, statusMessage: unavailable[locale] });
}
const description = (
  cv.value.about[0] || `${cv.value.role}. ${cv.value.headerLines.join(' · ')}`
).slice(0, 300);
const title = `${cv.value.name} — ${cv.value.role}`;
const canonical = homeUrl(locale);
const jsonLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'ProfilePage',
  name: title,
  url: canonical,
  mainEntity: {
    '@type': 'Person',
    name: cv.value.name,
    jobTitle: cv.value.role,
    url: homeUrl('en'),
  },
}).replace(/</g, '\\u003c');
useSeoMeta({
  title,
  description,
  ogType: 'profile',
  ogSiteName: 'Viktor Zhokhov',
  ogTitle: title,
  ogDescription: description,
  ogUrl: canonical,
  ogImage: `${siteUrl}/assets/portrait.jpg`,
});
useHead({
  link: [
    { rel: 'canonical', href: canonical },
    { rel: 'alternate', hreflang: 'en', href: homeUrl('en') },
    { rel: 'alternate', hreflang: 'ru', href: homeUrl('ru') },
    { rel: 'alternate', hreflang: 'es', href: homeUrl('es') },
    { rel: 'alternate', hreflang: 'x-default', href: homeUrl('en') },
  ],
  script: [{ type: 'application/ld+json', innerHTML: jsonLd }],
});
</script>

<template>
  <CvDocument v-if="cv" :cv="cv">
    <template v-if="locale === 'en'" #recommendations>
      <ClientOnly>
        <RecommendationCarousel />
      </ClientOnly>
    </template>
  </CvDocument>
</template>
