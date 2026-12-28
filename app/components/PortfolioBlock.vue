<script setup lang="ts">
import type { PortfolioBlock as Block } from '~/types/content';
const props = defineProps<{ block: Block; preview?: boolean }>();
const assetUrl = (id: string) =>
  `/portfolio-assets/${encodeURIComponent(id)}${props.preview ? '?preview=1' : ''}`;
</script>

<template>
  <section v-if="block.type === 'hero'" class="portfolio-hero-block">
    <div class="portfolio-hero-copy">
      <p class="portfolio-eyebrow">{{ block.role }}</p>
      <h1>{{ block.title }}</h1>
      <p class="portfolio-summary">{{ block.summary }}</p>
    </div>
    <ImageLightbox
      v-if="block.assetId"
      variant="portfolio"
      class="portfolio-hero-image"
      :src="assetUrl(block.assetId)"
      :alt="block.alt || ''"
      width="1440"
      height="960"
      loading="eager"
      fetchpriority="high"
    />
  </section>
  <section v-else-if="block.type === 'richText'" class="portfolio-richtext">
    <h2 v-if="block.heading">{{ block.heading }}</h2>
    <PortfolioMarkdown :source="block.text" />
  </section>
  <section v-else-if="block.type === 'gallery'" class="portfolio-section">
    <h2 v-if="block.heading">{{ block.heading }}</h2>
    <div class="portfolio-gallery">
      <figure v-for="(image, index) in block.images" :key="`${image.assetId}-${index}`">
        <ImageLightbox
          variant="portfolio"
          :caption="image.caption"
          :src="assetUrl(image.assetId)"
          :alt="image.alt"
          width="1440"
          height="960"
          :loading="index === 0 ? 'eager' : 'lazy'"
          decoding="async"
        />
        <figcaption v-if="image.caption">{{ image.caption }}</figcaption>
      </figure>
    </div>
  </section>
  <section v-else-if="block.type === 'featureList'" class="portfolio-section">
    <h2 v-if="block.heading">{{ block.heading }}</h2>
    <div class="portfolio-cards">
      <article v-for="(item, index) in block.items" :key="index" class="portfolio-card">
        <span class="portfolio-number">{{ String(index + 1).padStart(2, '0') }}</span>
        <h3>{{ item.title }}</h3>
        <p v-if="item.description">{{ item.description }}</p>
      </article>
    </div>
  </section>
  <section v-else-if="block.type === 'steps'" class="portfolio-section">
    <h2 v-if="block.heading">{{ block.heading }}</h2>
    <ol class="portfolio-steps">
      <li v-for="(item, index) in block.items" :key="index">
        <div>
          <h3>{{ item.title }}</h3>
          <p v-if="item.description">{{ item.description }}</p>
        </div>
      </li>
    </ol>
  </section>
  <figure v-else-if="block.type === 'quote'" class="portfolio-quote">
    <blockquote>{{ block.text }}</blockquote>
    <figcaption v-if="block.attribution">{{ block.attribution }}</figcaption>
  </figure>
  <section v-else-if="block.type === 'metrics'" class="portfolio-section">
    <h2 v-if="block.heading">{{ block.heading }}</h2>
    <dl class="portfolio-metrics">
      <div v-for="(item, index) in block.items" :key="index">
        <dt>{{ item.value }}</dt>
        <dd>{{ item.label }}</dd>
        <p v-if="item.detail">{{ item.detail }}</p>
      </div>
    </dl>
  </section>
  <section v-else class="portfolio-cta">
    <div>
      <h2>{{ block.heading }}</h2>
      <p>{{ block.text }}</p>
    </div>
    <a
      class="primary"
      :href="block.url"
      :target="block.url.startsWith('https://') ? '_blank' : undefined"
      :rel="block.url.startsWith('https://') ? 'noopener noreferrer' : undefined"
      >{{ block.linkLabel }} <span aria-hidden="true">↗</span></a
    >
  </section>
</template>
