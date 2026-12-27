<script setup lang="ts">
import type { PartyEndless } from "~/composables/usePartyHost";

defineProps<{ endless: PartyEndless | null }>();

const NOTES = {
  loading: "Looking up which songs people save to their playlists. The first time takes up to a minute; songs are added after that.",
  unavailable: "AnimeThemes didn't answer, so songs of any popularity can come up for now.",
  none: "No more songs that popular in this source. Choose Any, or draw from another source.",
};
</script>

<template>
  <p v-if="endless?.popularityNote" class="note" role="status">{{ NOTES[endless.popularityNote] }}</p>
</template>

<style scoped>
.note {
  margin: 0;
  color: var(--star);
  font-size: 14px;
  font-weight: 700;
}
</style>
