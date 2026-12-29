<script setup lang="ts">
import type { DueCounts } from "~/composables/useMyDecks";

// Anki's counter: what is left as new + learning + review, with the count the
// card on screen belongs to underlined. A card asked for two things can belong
// to two of them.
const props = withDefaults(defineProps<{ counts: DueCounts; current?: (keyof DueCounts)[] }>(), { current: () => [] });

const summary = computed(() => `${props.counts.new} new, ${props.counts.learning} learning, ${props.counts.review} to review`);
</script>

<template>
  <span class="due-counts" role="img" :aria-label="summary" :title="summary">
    <span class="new" :class="{ current: current.includes('new') }">{{ counts.new }}</span>
    <span class="plus">+</span>
    <span class="learning" :class="{ current: current.includes('learning') }">{{ counts.learning }}</span>
    <span class="plus">+</span>
    <span class="review" :class="{ current: current.includes('review') }">{{ counts.review }}</span>
  </span>
</template>

<style scoped>
.due-counts {
  display: inline-flex;
  gap: 6px;
  font: 700 16px/1.2 var(--font-sans);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.plus {
  color: var(--muted);
  font-weight: 400;
}

.new {
  color: var(--count-new);
}

.learning {
  color: var(--count-learning);
}

.review {
  color: var(--count-review);
}

.current {
  text-decoration: underline;
  text-decoration-thickness: 2px;
  text-underline-offset: 3px;
}
</style>
