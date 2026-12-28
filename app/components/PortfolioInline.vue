<script setup lang="ts">
interface Part {
  type: 'text' | 'strong' | 'emphasis' | 'code' | 'link';
  text: string;
  href?: string;
}

const props = defineProps<{ source: string }>();
function inline(value: string): Part[] {
  const pattern =
    /\*\*([^*]+)\*\*|(?<!\*)\*([^*]+)\*(?!\*)|`([^`]+)`|\[([^\]]+)\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<>()]+)/g;
  const parts: Part[] = [];
  let cursor = 0;
  for (const match of value.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > cursor) {
      parts.push({ type: 'text', text: value.slice(cursor, index) });
    }
    if (match[1]) {
      parts.push({ type: 'strong', text: match[1] });
    } else if (match[2]) {
      parts.push({ type: 'emphasis', text: match[2] });
    } else if (match[3]) {
      parts.push({ type: 'code', text: match[3] });
    } else if (match[4] && match[5]) {
      parts.push({ type: 'link', text: match[4], href: match[5] });
    } else if (match[6]) {
      const url = match[6].replace(/[.,;:!?]+$/, '');
      parts.push({ type: 'link', text: url, href: url });
      if (url.length < match[6].length) {
        parts.push({ type: 'text', text: match[6].slice(url.length) });
      }
    }
    cursor = index + match[0].length;
  }
  if (cursor < value.length) {
    parts.push({ type: 'text', text: value.slice(cursor) });
  }
  return parts.length ? parts : [{ type: 'text', text: value }];
}

const parts = computed(() => inline(props.source));
</script>

<template>
  <template v-for="(part, index) in parts" :key="index">
    <strong v-if="part.type === 'strong'">{{ part.text }}</strong>
    <em v-else-if="part.type === 'emphasis'">{{ part.text }}</em>
    <code v-else-if="part.type === 'code'">{{ part.text }}</code>
    <a
      v-else-if="part.type === 'link'"
      :href="part.href"
      target="_blank"
      rel="noopener noreferrer"
      >{{ part.text }}</a
    >
    <template v-else>{{ part.text }}</template>
  </template>
</template>
