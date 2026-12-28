<script setup lang="ts">
import { MARK_ICONS, type PartyMark } from "~/utils/partyMarks";

defineProps<{
  marks: readonly PartyMark[];
  // Spelled out, one tag each, for when there is time to read only once.
  labelled?: boolean;
}>();
</script>

<template>
  <span v-if="marks.length" class="mark-tags" :class="{ labelled }">
    <span v-for="mark in marks" :key="mark" class="mark" :class="mark" :role="labelled ? undefined : 'img'" :aria-label="labelled ? undefined : MARK_ICONS[mark].label" :title="MARK_ICONS[mark].label">
      <PartyIcon :name="MARK_ICONS[mark].icon" />
      <span v-if="labelled">{{ MARK_ICONS[mark].label }}</span>
    </span>
  </span>
</template>

<style scoped>
.mark-tags {
  display: inline-flex;
  vertical-align: middle;
  gap: 0.2em;
  line-height: 1.2;
  white-space: nowrap;
  text-shadow: none;
}

.mark-tags:not(.labelled),
.labelled .mark {
  padding: 0.1em 0.4em;
  border-radius: var(--radius-pill);
  /* The icons keep their own colours, so they sit on the same light ground in every theme. */
  background: var(--mark-ground);
}

.mark-tags:not(.labelled) .party-icon {
  width: 1.4em;
  height: 1.4em;
}

.labelled {
  flex-wrap: wrap;
  gap: 0.3em;
}

.mark {
  display: inline-flex;
  align-items: center;
  gap: 0.3em;
  font-weight: 700;
}

.anime {
  color: var(--mark-anime);
}

.slot {
  color: var(--mark-slot);
}

.song {
  color: var(--mark-song);
}

.artist {
  color: var(--mark-artist);
}

.choice {
  color: var(--mark-choice);
}

.own {
  color: var(--mark-own);
}
</style>
