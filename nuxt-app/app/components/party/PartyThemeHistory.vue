<script setup lang="ts">
import type { PartyHistoryShow } from "~/composables/usePartyDisplay";
import { splitHistory, versionsLabel } from "~/utils/partyThemeHistory";

const props = defineProps<{ shows: PartyHistoryShow[] }>();

const parts = computed(() => splitHistory(props.shows));
</script>

<template>
  <section class="history" aria-label="Openings and endings">
    <details v-for="group in parts" :key="group.id" class="history-group" :open="group.id === 'current'">
      <summary>{{ group.label }}</summary>
      <template v-for="(show, index) in group.shows" :key="index">
        <p v-if="group.id === 'other'" class="history-show">{{ show.title }}<span v-if="show.year"> ({{ show.year }})</span></p>
        <ul class="history-list">
          <li v-for="(theme, row) in show.themes" :key="row" class="history-row" :class="theme.match">
            <span class="history-slot">{{ formatThemeSlotLabel(theme.slot) }}</span>
            <span class="history-text">
              <span class="history-song">{{ theme.song }}</span>
              <small>{{ [theme.artist, versionsLabel(theme.versions)].filter(Boolean).join(" · ") }}</small>
            </span>
            <span v-if="theme.match" class="history-tag">{{ theme.match === "playing" ? "Playing" : "Same song" }}</span>
          </li>
        </ul>
      </template>
    </details>
  </section>
</template>

<style scoped>
.history {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 14px;
  text-align: left;
}

.history p {
  margin: 0;
}

.history-group summary {
  padding: 4px 0;
  font-weight: 700;
  cursor: pointer;
}

.history .history-show {
  margin-top: 8px;
  color: var(--accent-secondary);
  font-weight: 700;
}

.history-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.history-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 5px 6px;
  border-bottom: 1px solid var(--border);
}

.history-row.playing,
.history-row.same {
  background: color-mix(in srgb, var(--pass) 16%, transparent);
}

.history-slot {
  flex: none;
  min-width: 3.2em;
  color: var(--muted);
  font-weight: 700;
}

.history-text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.history-song {
  font-weight: 700;
}

.history-text small {
  display: block;
  color: var(--muted);
  font-size: 12px;
}

.history-tag {
  flex: none;
  color: var(--pass);
  font-size: 12px;
  font-weight: 700;
}
</style>
