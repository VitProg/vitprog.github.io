<script setup lang="ts">
import type { Locale, CvLocaleProjection } from '~/types/content'
const locale: Locale = 'en'
const { data: cv, error } = await useFetch<CvLocaleProjection>('/api/public/cv', { query: { locale } })
if (error.value || !cv.value) throw createError({ statusCode: 404, statusMessage: 'CV is unavailable' })
const about = cv.value.sections.find((section) => section.id === 'about')
const intro = about?.blocks.find((block) => block.type === 'paragraph')
const description = (intro?.type === 'paragraph' ? intro.text : `${cv.value.role}. ${cv.value.headerLines.join(' · ')}`).slice(0, 300)
const title = `${cv.value.name} — ${cv.value.role}`
const canonical = 'https://vikbite.eu/'
const jsonLd = JSON.stringify({ '@context': 'https://schema.org', '@type': 'ProfilePage', name: title, url: canonical, mainEntity: { '@type': 'Person', name: cv.value.name, jobTitle: cv.value.role, url: canonical } }).replace(/</g, '\\u003c')
useSeoMeta({ title, description, ogType: 'profile', ogSiteName: 'Viktor Zhokhov', ogTitle: title, ogDescription: description, ogUrl: canonical, ogImage: 'https://vikbite.eu/assets/portrait.jpg' })
useHead({ link: [
  { rel: 'canonical', href: canonical },
  { rel: 'alternate', hreflang: 'en', href: 'https://vikbite.eu/' },
  { rel: 'alternate', hreflang: 'ru', href: 'https://vikbite.eu/ru/' },
  { rel: 'alternate', hreflang: 'es', href: 'https://vikbite.eu/es/' },
  { rel: 'alternate', hreflang: 'x-default', href: 'https://vikbite.eu/' },
], script: [{ type: 'application/ld+json', innerHTML: jsonLd }] })
</script>

<template>
  <CvDocument v-if="cv" :cv="cv">
    <template #recommendations><ClientOnly><RecommendationCarousel /></ClientOnly></template>
  </CvDocument>
</template>
