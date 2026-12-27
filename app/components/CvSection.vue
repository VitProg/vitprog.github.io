<script setup lang="ts">
import type { CvBlock, CvSection } from '~/types/content'
const props = withDefaults(defineProps<{ section: CvSection; excludedBlockIds?: string[] }>(), { excludedBlockIds: () => [] })
const blocks = computed(() => props.section.blocks.filter((block) => !props.excludedBlockIds.includes(block.id)))
const isExperience = computed(() => props.section.id === 'experience')
const isProjects = computed(() => props.section.id === 'projects')
const isDetails = computed(() => ['education', 'certifications', 'languages', 'skills'].includes(props.section.id))
function splitGroups(items: CvBlock[]): CvBlock[][] {
  const groups: CvBlock[][] = []
  let current: CvBlock[] = []
  for (const block of items) {
    if (block.type === 'subheading' && block.level === 3 && current.length) { groups.push(current); current = [block] }
    else current.push(block)
  }
  if (current.length) groups.push(current)
  return groups
}
const groups = computed(() => splitGroups(blocks.value))
</script>

<template>
  <section v-if="isExperience" id="experience" class="experience reveal">
    <div class="section-title"><span class="section-dot" aria-hidden="true" /><h2>{{ section.title }}</h2></div>
    <div class="timeline"><article v-for="(group, index) in groups" :key="index" class="job reveal"><CvBlocks :blocks="group" /></article></div>
  </section>
  <section v-else-if="isProjects" id="projects" class="reveal">
    <div class="section-title"><span class="section-dot" aria-hidden="true" /><h2>{{ section.title }}</h2></div>
    <div class="projects"><article v-for="(group, index) in groups" :key="index" class="project reveal"><CvBlocks :blocks="group" /></article></div>
  </section>
  <section v-else-if="isDetails" :id="section.id" class="detail-card reveal">
    <h2>{{ section.title }}</h2><CvBlocks :blocks="blocks" :bold-prefix="section.id === 'skills'" />
  </section>
  <section v-else :id="section.id" :class="[section.id, 'reveal']">
    <div class="section-title"><span class="section-dot" aria-hidden="true" /><h2>{{ section.title }}</h2></div><CvBlocks :blocks="blocks" />
  </section>
</template>
