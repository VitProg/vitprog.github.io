<script setup lang="ts">
import type { CvLocaleProjection } from '~/types/content'
const props = withDefaults(defineProps<{ cv: CvLocaleProjection; preview?: boolean }>(), { preview: false })
useResponseHeader('Cache-Control').value = props.preview ? 'no-store' : 'no-cache'
const about = computed(() => props.cv.sections.find((section) => section.id === 'about'))
const intro = computed(() => about.value?.blocks.find((block) => block.type === 'paragraph'))
const introText = computed(() => intro.value?.type === 'paragraph' ? intro.value.text : '')
const excludedIntro = computed(() => intro.value ? [intro.value.id] : [])
const detailIds = new Set(['education', 'certifications', 'languages', 'skills'])
const mainSections = computed(() => props.cv.sections.filter((section) => !detailIds.has(section.id) && section.id !== 'contact'))
const detailSections = computed(() => props.cv.sections.filter((section) => detailIds.has(section.id) && section.id !== 'skills'))
const skillsSection = computed(() => props.cv.sections.find((section) => section.id === 'skills'))
const contactSection = computed(() => props.cv.sections.find((section) => section.id === 'contact'))
const contactEmail = computed(() => {
  const text = contactSection.value?.blocks.flatMap((block) => block.type === 'list' ? block.items : block.type === 'paragraph' ? [block.text] : []).join(' ') ?? ''
  return text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? ''
})
</script>

<template>
  <main id="main" class="cv-document">
    <section class="hero">
      <div class="hero-inner">
        <div class="hero-copy">
          <div class="eyebrow"><span class="status" />{{ cv.headerLines[0] || 'Product engineering' }}</div>
          <h1>{{ cv.name }}</h1>
          <p class="role">{{ cv.role }}</p>
          <p v-if="cv.headline" class="tag">{{ cv.headline }}</p>
          <p v-if="introText" class="intro">{{ introText }}</p>
          <p v-if="cv.headerLines.length > 1" class="tag">{{ cv.headerLines.slice(1).join(' · ') }}</p>
          <div class="actions">
            <a v-if="!preview" class="secondary" :href="`/cv/${cv.locale}.pdf`" target="_blank" rel="noopener noreferrer">{{ cv.locale === 'ru' ? 'Открыть PDF' : cv.locale === 'es' ? 'Abrir PDF' : 'Open PDF' }}</a>
            <a v-if="contactEmail" class="primary" :href="`mailto:${contactEmail}`">{{ cv.locale === 'ru' ? 'Написать' : cv.locale === 'es' ? 'Escribir' : 'Get in touch' }} <span aria-hidden="true">↗</span></a>
          </div>
        </div>
        <div class="portrait-wrap"><img class="portrait" src="/assets/portrait.jpg" :alt="cv.name" width="238" height="238" fetchpriority="high"></div>
      </div>
    </section>
    <div class="content">
      <CvSection v-for="section in mainSections" :key="section.id" :section="section" :excluded-block-ids="section.id === 'about' ? excludedIntro : []" />
      <div v-if="detailSections.length" class="details"><CvSection v-for="section in detailSections" :key="section.id" :section="section" /></div>
      <CvSection v-if="skillsSection" :section="skillsSection" />
      <slot name="recommendations" />
      <CvSection v-if="contactSection" :section="contactSection" />
    </div>
  </main>
</template>
