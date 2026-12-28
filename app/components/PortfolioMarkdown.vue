<script setup lang="ts">
type MarkdownBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'heading'; level: 3 | 4; text: string }
  | { type: 'list'; ordered: boolean; items: string[] };

const props = defineProps<{ source: string }>();
const nodes = computed<MarkdownBlock[]>(() => {
  const result: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    const text = paragraph.join(' ').trim();
    if (text) {
      result.push({ type: 'paragraph', text });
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
        text: heading[2],
      });
      index++;
      continue;
    }
    const bullet = /^\s*[-*]\s+(.+)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    if (bullet || ordered) {
      flush();
      const isOrdered = Boolean(ordered);
      const items: string[] = [];
      while (index < lines.length) {
        const match = isOrdered
          ? /^\s*\d+[.)]\s+(.+)$/.exec(lines[index] ?? '')
          : /^\s*[-*]\s+(.+)$/.exec(lines[index] ?? '');
        if (!match?.[1]) {
          break;
        }
        items.push(match[1]);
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
      <PortfolioInline :source="node.text" />
    </component>
    <component :is="node.ordered ? 'ol' : 'ul'" v-else-if="node.type === 'list'">
      <li v-for="(item, itemIndex) in node.items" :key="itemIndex">
        <PortfolioInline :source="item" />
      </li>
    </component>
    <p v-else><PortfolioInline :source="node.text" /></p>
  </template>
</template>
