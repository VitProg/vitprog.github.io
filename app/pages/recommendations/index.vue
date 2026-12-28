<script setup lang="ts">
import type { Recommendation } from '~/types/content';
const { data: recommendations, error } = await useFetch<Recommendation[]>(
  '/api/public/recommendations',
);
if (error.value) {
  throw createError({
    statusCode: 503,
    statusMessage: 'Recommendations are temporarily unavailable',
  });
}
const items = computed(() => recommendations.value ?? []);
const canonical = 'https://vikbite.eu/recommendations/';
useSeoMeta({
  title: 'Recommendations · Viktor Zhokhov',
  description:
    'Professional recommendations for Viktor Zhokhov, with links to their original LinkedIn posts.',
  ogType: 'website',
  ogSiteName: 'Viktor Zhokhov',
  ogUrl: canonical,
});
useHead({
  link: [
    { rel: 'canonical', href: canonical },
    { rel: 'alternate', hreflang: 'en', href: canonical },
  ],
});
useResponseHeader('Cache-Control').value = 'no-cache';
const dateText = (date: string | null) =>
  date
    ? new Date(`${date}T00:00:00`).toLocaleDateString('en', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';
</script>
<template>
  <main id="main" class="recommendations-page">
    <header>
      <p class="eyebrow">What colleagues say</p>
      <h1>Recommendations</h1>
      <p>
        Selected professional recommendations. Each entry links to its original LinkedIn source.
      </p>
    </header>
    <ol v-if="items.length" class="recommendation-list">
      <li v-for="item in items" :key="item.id">
        <blockquote>{{ item.text }}</blockquote>
        <RecommendationPerson
          :name="item.authorName"
          :asset-id="item.avatarAssetId"
          :profile-url="item.authorProfileUrl"
          :relationship="item.relationship"
          details-class="recommendation-author"
        >
          <strong>{{ item.authorName }}</strong><span v-if="item.authorRole">{{
            item.authorRole
          }}</span
          ><time v-if="item.date" :datetime="item.date">{{ dateText(item.date) }}</time
          ><a :href="item.linkedinUrl" target="_blank" rel="noopener noreferrer"
            >Original on LinkedIn<span class="sr-only"> by {{ item.authorName }}</span></a
          >
        </RecommendationPerson>
      </li>
    </ol>
    <p v-else class="empty">Recommendations will appear here soon.</p>
  </main>
</template>
