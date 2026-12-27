<script setup lang="ts">
import { MARK_ICONS, type PartyMark } from "~/utils/partyMarks";

defineProps<{ marks: readonly PartyMark[] }>();
</script>

<template>
  <span v-if="marks.length" class="mark-tags">
    <span v-for="mark in marks" :key="mark" role="img" :aria-label="MARK_ICONS[mark].label" :title="MARK_ICONS[mark].label">{{ MARK_ICONS[mark].icon }}</span>
  </span>
</template>

<style scoped>
.mark-tags {
  display: inline-flex;
  gap: 0.2em;
  padding: 0.12em 0.4em;
  border-radius: var(--radius-pill);
  /* Some emojis are drawn black, so they need a light ground on every theme. */
  background: var(--text-on-scrim);
  text-shadow: none;
  line-height: 1.2;
  white-space: nowrap;
}
</style>
