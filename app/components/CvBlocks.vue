<script setup lang="ts">
import type { CvBlock } from '~/types/content'
const props = withDefaults(defineProps<{ blocks: CvBlock[]; boldPrefix?: boolean }>(), { boldPrefix: false })
function splitPrefix(text: string) {
  const colon = props.boldPrefix ? text.indexOf(':') : -1
  return colon > 0 ? { prefix: text.slice(0, colon + 1), rest: text.slice(colon + 1) } : { prefix: '', rest: text }
}
</script>

<template>
  <template v-for="block in blocks" :key="block.id">
    <p v-if="block.type === 'paragraph'">
      <template v-if="splitPrefix(block.text).prefix"><strong>{{ splitPrefix(block.text).prefix }}</strong>{{ splitPrefix(block.text).rest }}</template>
      <template v-else>{{ block.text }}</template>
    </p>
    <ul v-else-if="block.type === 'list'"><li v-for="(item, index) in block.items" :key="index">
      <template v-if="splitPrefix(item).prefix"><strong>{{ splitPrefix(item).prefix }}</strong>{{ splitPrefix(item).rest }}</template>
      <template v-else>{{ item }}</template>
    </li></ul>
    <h3 v-else-if="block.level === 3"><template v-if="splitPrefix(block.text).prefix"><strong>{{ splitPrefix(block.text).prefix }}</strong>{{ splitPrefix(block.text).rest }}</template><template v-else>{{ block.text }}</template></h3>
    <h4 v-else><template v-if="splitPrefix(block.text).prefix"><strong>{{ splitPrefix(block.text).prefix }}</strong>{{ splitPrefix(block.text).rest }}</template><template v-else>{{ block.text }}</template></h4>
  </template>
</template>
