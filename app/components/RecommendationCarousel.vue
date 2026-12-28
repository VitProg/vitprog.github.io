<script setup lang="ts">
import type { Recommendation } from '~/types/content';
const items = ref<Recommendation[]>([]);
const index = ref(0);
const hovered = ref(false);
const focused = ref(false);
const userPaused = ref(false);
const documentVisible = ref(true);
const loaded = ref(false);
const key = 'vikbite-first-recommendation';
const paused = computed(
  () => hovered.value || focused.value || userPaused.value || !documentVisible.value,
);
const current = computed(() => items.value[index.value % (items.value.length || 1)]);
let timer: ReturnType<typeof setInterval> | undefined;
let disposed = false;
const updateVisibility = () => {
  documentVisible.value = document.visibilityState === 'visible';
};
onMounted(async () => {
  updateVisibility();
  document.addEventListener('visibilitychange', updateVisibility);
  let recommendations: Recommendation[];
  try {
    recommendations = (await $fetch<Recommendation[]>('/api/public/recommendations')).filter(
      (item) => item.visible,
    );
  } catch {
    recommendations = [];
  }
  if (disposed) {
    return;
  }
  items.value = recommendations;
  if (items.value.length > 1) {
    let previous = '';
    try {
      previous = sessionStorage.getItem(key) ?? '';
    } catch {
      /* storage may be disabled */
    }
    const candidates = items.value
      .map((item, i) => i)
      .filter((i) => items.value[i]?.id !== previous);
    index.value = candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
  }
  const selected = items.value[index.value];
  if (selected) {
    try {
      sessionStorage.setItem(key, selected.id);
    } catch {
      /* storage may be disabled */
    }
  }
  loaded.value = true;
});
watch(
  [() => items.value.length, paused],
  () => {
    if (timer) {
      clearInterval(timer);
    }
    if (
      items.value.length < 2 ||
      paused.value ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    timer = setInterval(() => {
      index.value = (index.value + 1) % items.value.length;
    }, 9000);
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  disposed = true;
  if (timer) {
    clearInterval(timer);
  }
  document.removeEventListener('visibilitychange', updateVisibility);
});
function move(offset: number) {
  index.value = (index.value + offset + items.value.length) % items.value.length;
}
</script>

<template>
  <section
    v-if="loaded && current"
    class="recommendation-carousel"
    aria-label="Recommendations"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="focused = false"
  >
    <div class="recommendation-carousel__top">
      <span>Recommendations</span><span>{{ index + 1 }} / {{ items.length }}</span>
    </div>
    <blockquote class="recommendation-carousel__quote">“{{ current.text }}”</blockquote>
    <div class="recommendation-carousel__bottom">
      <RecommendationPerson
        :name="current.authorName"
        :asset-id="current.avatarAssetId"
        :profile-url="current.authorProfileUrl"
        :relationship="current.relationship"
      >
        <strong>{{ current.authorName }}</strong><span
          v-if="current.authorRole"
          class="recommendation-carousel__role"
          >{{ current.authorRole }}</span
        ><a :href="current.linkedinUrl" target="_blank" rel="noopener noreferrer"
          >View LinkedIn recommendation<span class="sr-only"> by {{ current.authorName }}</span></a
        >
      </RecommendationPerson>
      <div v-if="items.length > 1" class="recommendation-carousel__controls">
        <button type="button" aria-label="Previous recommendation" @click="move(-1)">←</button
        ><button type="button" aria-label="Next recommendation" @click="move(1)">→</button
        ><button
          type="button"
          :aria-label="userPaused ? 'Resume automatic rotation' : 'Pause automatic rotation'"
          @click="userPaused = !userPaused"
        >
          {{ userPaused ? 'Play' : 'Pause' }}
        </button>
      </div>
    </div>
    <NuxtLink class="recommendation-carousel__all" to="/recommendations/"
      >See all recommendations</NuxtLink
    >
  </section>
</template>
