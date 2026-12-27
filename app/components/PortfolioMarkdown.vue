<script setup lang="ts">
interface Part {
  type: 'text' | 'strong' | 'emphasis' | 'code' | 'link';
  text: string;
  href?: string;
}
type Node = {
  type: 'paragraph' | 'heading' | 'list';
  level?: 3 | 4;
  ordered?: boolean;
  parts?: Part[];
  items?: Part[][];
};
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
const nodes = computed<Node[]>(() => {
  const result: Node[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    const text = paragraph.join(' ').trim();
    if (text) {
      result.push({ type: 'paragraph', parts: inline(text) });
    }
    paragraph = [];
  };
  const lines = props.source.replace(/\r\n?/g, '\n').split('\n');
  for (let index = 0; index < lines.length;) {
    const line = lines[index] ?? '';
    if (!line.trim()) {
      flush();
      index++;
      continue;
    }
    const heading = /^(#{2,4})\s+(.+)$/.exec(line);
    if (heading?.[1] && heading[2]) {
      flush();
      result.push({
        type: 'heading',
        level: heading[1].length === 2 ? 3 : 4,
        parts: inline(heading[2]),
      });
      index++;
      continue;
    }
    const bullet = /^\s*[-*]\s+(.+)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    if (bullet || ordered) {
      flush();
      const isOrdered = Boolean(ordered);
      const items: Part[][] = [];
      while (index < lines.length) {
        const match = isOrdered
          ? /^\s*\d+[.)]\s+(.+)$/.exec(lines[index] ?? '')
          : /^\s*[-*]\s+(.+)$/.exec(lines[index] ?? '');
        if (!match?.[1]) {
          break;
        }
        items.push(inline(match[1]));
        index++;
      }
      result.push({ type: 'list', ordered: isOrdered, items });
      continue;
    }
    paragraph.push(line.trim());
    index++;
  }
  flush();
  return result;
});
</script>

<template>
  <template v-for="(node, index) in nodes" :key="index">
    <component :is="node.level === 3 ? 'h3' : 'h4'" v-if="node.type === 'heading'">
      <template v-for="(part, partIndex) in node.parts" :key="partIndex"
        ><strong v-if="part.type === 'strong'">{{ part.text }}</strong
        ><em v-else-if="part.type === 'emphasis'">{{ part.text }}</em
        ><code v-else-if="part.type === 'code'">{{ part.text }}</code
        ><a
          v-else-if="part.type === 'link'"
          :href="part.href"
          target="_blank"
          rel="noopener noreferrer"
          >{{ part.text }}</a
        ><template v-else>{{ part.text }}</template></template
      >
    </component>
    <component :is="node.ordered ? 'ol' : 'ul'" v-else-if="node.type === 'list'"
      ><li v-for="(item, itemIndex) in node.items" :key="itemIndex">
        <template v-for="(part, partIndex) in item" :key="partIndex"
          ><strong v-if="part.type === 'strong'">{{ part.text }}</strong
          ><em v-else-if="part.type === 'emphasis'">{{ part.text }}</em
          ><code v-else-if="part.type === 'code'">{{ part.text }}</code
          ><a
            v-else-if="part.type === 'link'"
            :href="part.href"
            target="_blank"
            rel="noopener noreferrer"
            >{{ part.text }}</a
          ><template v-else>{{ part.text }}</template></template
        >
      </li></component
    >
    <p v-else>
      <template v-for="(part, partIndex) in node.parts" :key="partIndex"
        ><strong v-if="part.type === 'strong'">{{ part.text }}</strong
        ><em v-else-if="part.type === 'emphasis'">{{ part.text }}</em
        ><code v-else-if="part.type === 'code'">{{ part.text }}</code
        ><a
          v-else-if="part.type === 'link'"
          :href="part.href"
          target="_blank"
          rel="noopener noreferrer"
          >{{ part.text }}</a
        ><template v-else>{{ part.text }}</template></template
      >
    </p>
  </template>
</template>
