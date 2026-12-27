<script setup lang="ts">
import type { Locale, PortfolioPage } from '~/types/content';
const props = withDefaults(
  defineProps<{ page: PortfolioPage; locale: Locale; preview?: boolean }>(),
  { preview: false },
);
const content = computed(() => props.page.locales[props.locale]);
if (!content.value) {
  throw createError({
    statusCode: 404,
    statusMessage: 'This project is not available in this language',
  });
}
const prefix = computed(() => (props.locale === 'en' ? '' : `/${props.locale}`));
const path = computed(() => `${prefix.value}/portfolio/${props.page.slug}/`);
const availableLocales = computed(() =>
  (['en', 'ru', 'es'] as Locale[]).filter((code) => props.page.locales[code] !== null),
);
const langState = useState<Locale[]>('site.availableLocales', () => ['en', 'ru', 'es']);
if (import.meta.server) {
  langState.value = availableLocales.value;
}
const hero = computed(() => content.value?.blocks.find((block) => block.type === 'hero'));
const ogImage = computed(() =>
  hero.value?.type === 'hero' && hero.value.assetId
    ? `https://vikbite.eu/portfolio-assets/${hero.value.assetId}`
    : 'https://vikbite.eu/assets/portrait.jpg',
);
const canonical = computed(() => `https://vikbite.eu${path.value}`);
const jsonLd = computed(() =>
  JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: content.value?.title,
    description: content.value?.description,
    url: canonical.value,
    author: { '@type': 'Person', name: 'Viktor Zhokhov', url: 'https://vikbite.eu/' },
  }).replace(/</g, '\\u003c'),
);
useSeoMeta({
  title: () => `${content.value?.title} — Viktor Zhokhov`,
  description: () => content.value?.description,
  ogType: 'article',
  ogSiteName: 'Viktor Zhokhov',
  ogTitle: () => `${content.value?.title} — Viktor Zhokhov`,
  ogDescription: () => content.value?.description,
  ogUrl: () => canonical.value,
  ogImage: () => ogImage.value,
  robots: () => (props.preview ? 'noindex,nofollow' : 'index,follow'),
});
useHead(() => ({
  link: [
    { rel: 'canonical', href: canonical.value },
    ...availableLocales.value.map((code) => ({
      rel: 'alternate' as const,
      hreflang: code,
      href: `https://vikbite.eu${code === 'en' ? '' : `/${code}`}/portfolio/${props.page.slug}/`,
    })),
  ],
  script: [{ type: 'application/ld+json', innerHTML: jsonLd.value }],
}));
useResponseHeader('Cache-Control').value = props.preview ? 'no-store' : 'no-cache';
</script>

<template>
  <main id="main" class="portfolio-page">
    <nav
      class="breadcrumbs"
      :aria-label="
        locale === 'ru'
          ? 'Навигационная цепочка'
          : locale === 'es'
            ? 'Ruta de navegación'
            : 'Breadcrumb'
      "
    >
      <NuxtLink :to="`${prefix}/portfolio/`">{{
        locale === 'ru' ? 'Портфолио' : locale === 'es' ? 'Portafolio' : 'Portfolio'
      }}</NuxtLink><span aria-hidden="true">/</span><span>{{ content?.title }}</span>
    </nav>
    <PortfolioBlock
      v-for="block in content?.blocks"
      :key="block.id"
      :block="block"
      :preview="preview"
    />
  </main>
</template>
