<script setup lang="ts">
import type { Locale, PortfolioPageSummary } from '~/types/content';
const props = withDefaults(defineProps<{ locale?: Locale }>(), { locale: 'en' });
const label = computed(() =>
  props.locale === 'ru' ? 'Портфолио' : props.locale === 'es' ? 'Portafolio' : 'Portfolio',
);
const description = computed(() =>
  props.locale === 'ru'
    ? 'Избранные проекты и продуктовая инженерная работа Виктора Жохова.'
    : props.locale === 'es'
      ? 'Proyectos seleccionados e ingeniería de producto de Viktor Zhokhov.'
      : 'Selected projects and product engineering work by Viktor Zhokhov.',
);
const path = props.locale === 'en' ? '/portfolio/' : `/${props.locale}/portfolio/`;
const { data: response, error } = await useFetch<{ pages: PortfolioPageSummary[] }>(
  '/api/public/portfolio',
  { query: { locale: props.locale } },
);
if (error.value) {
  throw createError({ statusCode: 503, statusMessage: 'Portfolio is temporarily unavailable' });
}
const pages = computed(() => response.value?.pages ?? []);
const canonical = `https://vikbite.eu${path}`;
const available = ['en', 'ru', 'es'] as const;
const langState = useState<Locale[]>('site.availableLocales', () => ['en', 'ru', 'es']);
if (import.meta.server) {
  langState.value = [...available];
}
useResponseHeader('Cache-Control').value = 'no-cache';
useSeoMeta({
  title: `${label.value} — Viktor Zhokhov`,
  description: description.value,
  ogType: 'website',
  ogSiteName: 'Viktor Zhokhov',
  ogTitle: `${label.value} — Viktor Zhokhov`,
  ogDescription: description.value,
  ogUrl: canonical,
  robots: pages.value.length ? 'index,follow' : 'noindex,follow',
});
useHead({
  link: [
    { rel: 'canonical', href: canonical },
    ...available.map((locale) => ({
      rel: 'alternate' as const,
      hreflang: locale,
      href: `https://vikbite.eu${locale === 'en' ? '' : `/${locale}`}/portfolio/`,
    })),
    { rel: 'alternate', hreflang: 'x-default', href: 'https://vikbite.eu/portfolio/' },
  ],
});
</script>

<template>
  <main id="main" class="portfolio-index">
    <header class="portfolio-index-heading">
      <p class="portfolio-eyebrow">Viktor Zhokhov</p>
      <h1>{{ label }}</h1>
      <p>{{ description }}</p>
    </header>
    <div v-if="pages.length" class="portfolio-index-grid">
      <article v-for="(page, index) in pages" :key="page.id" class="portfolio-index-card reveal">
        <span class="portfolio-number">{{ String(index + 1).padStart(2, '0') }}</span>
        <h2>
          <NuxtLink :to="`${path}${page.slug}/`">{{ page.title }}</NuxtLink>
        </h2>
        <p class="portfolio-index-role">{{ page.role }}</p>
        <p>{{ page.description }}</p>
        <NuxtLink class="portfolio-read-more" :to="`${path}${page.slug}/`"
          >{{ locale === 'ru' ? 'О проекте' : locale === 'es' ? 'Ver proyecto' : 'View project' }}
          <span aria-hidden="true">↗</span></NuxtLink
        >
      </article>
    </div>
    <p v-else class="portfolio-empty">
      {{
        locale === 'ru'
          ? 'Проекты скоро появятся.'
          : locale === 'es'
            ? 'Próximamente habrá proyectos.'
            : 'Projects will be added soon.'
      }}
    </p>
  </main>
</template>
