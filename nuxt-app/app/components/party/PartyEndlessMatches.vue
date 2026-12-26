<script setup lang="ts">
import type { PartyCatalogNote } from "~/composables/usePartyHost";

const props = defineProps<{ note: PartyCatalogNote }>();

const summary = computed(() => (props.note.matching === 1 ? "1 song matches" : `${props.note.matching} songs match`));
</script>

<template>
  <p v-if="note.noMatch" class="matches warn" role="status">
    No songs outside your library match these filters. Loosen them to keep the playlist going.
  </p>
  <p v-else-if="note.usedUp" class="matches warn" role="status">
    Every matching song ({{ note.matching }}) is already in the queue. Loosen the filters for more.
  </p>
  <p v-else-if="note.matching !== null" class="matches">{{ summary }} these filters.</p>
</template>

<style scoped>
.matches {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.warn {
  color: var(--fail);
  font-weight: 700;
}
</style>
