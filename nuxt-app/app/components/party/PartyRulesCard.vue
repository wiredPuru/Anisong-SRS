<script setup lang="ts">
import { ruleRuns, sliceColors, type RuleColor } from "#shared/partyRules";

const props = defineProps<{ text: string; colors: RuleColor[]; size: number; divided?: boolean }>();

// The theme's own glow can wash out a host-picked color, so it gets a contrasting edge, as strong as the host sets it.
function colorStyle(color?: string) {
  if (!color) return;
  const rgb = parseInt(color.slice(1), 16);
  const brightness = (rgb >> 16) * 0.299 + ((rgb >> 8) & 255) * 0.587 + (rgb & 255) * 0.114;
  const shadow = `rgb(${brightness > 140 ? "0 0 0" : "255 255 255"} / calc(0.8 * var(--panel-shadow, 1)))`;
  return { color, textShadow: `0 0 2px ${shadow}, 0 1px 3px ${shadow}` };
}

const lines = computed(() => Array.from(props.text.matchAll(/[^\r\n]+/g), (match) => {
  const text = match[0].trim();
  const start = match.index! + match[0].length - match[0].trimStart().length;
  return ruleRuns(text, sliceColors(props.colors, start, start + text.length));
}).filter((line) => line.length));
</script>

<template>
  <section class="rules" :class="{ divided }" :style="{ '--rules-scale': size / 100 }" aria-label="Rules">
    <h2 class="kai-banner kai-banner-neutral rules-title">Rules</h2>
    <ul class="rules-list">
      <li v-for="(line, i) in lines" :key="i"><span v-for="(run, j) in line" :key="j" :style="colorStyle(run.color)">{{ run.text }}</span></li>
    </ul>
  </section>
</template>

<style scoped>
.rules {
  display: flex;
  flex-direction: column;
  gap: calc(10px * var(--rules-scale));
}

.rules.divided {
  padding-bottom: 10px;
  border-bottom: 2px dashed var(--border);
}

.rules-title {
  align-self: flex-start;
  margin: 0;
  color: var(--muted);
  font-size: calc(clamp(16px, 1.6vw, 2.41vh) * var(--rules-scale));
}

.rules-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: calc(4px * var(--rules-scale));
  font-size: calc(clamp(14px, 1.3vw, 2.1vh) * var(--rules-scale));
  line-height: 1.3;
  overflow-wrap: anywhere;
}
</style>
