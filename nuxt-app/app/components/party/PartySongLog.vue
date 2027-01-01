<script setup lang="ts">
import type { PartyHistoryShow } from "~/composables/usePartyDisplay";
import type { PartyLogEntry, PartyPhoneAnswer } from "~/composables/usePartyPlayer";
import { revealFactLine } from "~/utils/partyRevealFacts";
import { downloadSongLog } from "~/utils/partySongExport";

const api = usePartyPlayerApi();
defineProps<{ entries: PartyLogEntry[]; myId: number | null }>();

interface SongDetail {
  answer: PartyPhoneAnswer;
  history: PartyHistoryShow[] | null;
}

const LOG_OPEN_KEY = "gaqParty:songLogOpen";
const logOpen = ref(true);

onMounted(() => {
  try {
    logOpen.value = localStorage.getItem(LOG_OPEN_KEY) !== "0";
  } catch {
    // Without storage it just starts open.
  }
});

function onLogToggle(event: Event) {
  logOpen.value = (event.target as HTMLDetailsElement).open;
  try {
    localStorage.setItem(LOG_OPEN_KEY, logOpen.value ? "1" : "0");
  } catch {
    // The choice then lasts until a reload.
  }
}

// The song is part of the key: a new game starts its numbers over.
const keyOf = (entry: PartyLogEntry) => `${entry.number} ${entry.anime} ${entry.song}`;
const openKey = ref<string | null>(null);
const details = ref<Record<string, SongDetail>>({});
const failed = ref<string | null>(null);

async function toggleSong(entry: PartyLogEntry) {
  const key = keyOf(entry);
  openKey.value = openKey.value === key ? null : key;
  if (openKey.value) await load(entry);
}

async function load(entry: PartyLogEntry) {
  const key = keyOf(entry);
  if (details.value[key]) return;
  failed.value = null;
  try {
    details.value[key] = await $fetch<SongDetail>(api("song"), { query: { number: entry.number } });
  } catch {
    if (openKey.value === key) failed.value = key;
  }
}

</script>

<template>
  <p v-if="!entries.length" class="log-empty">Songs show up here once they've played.</p>
  <details v-else class="song-log" :open="logOpen" @toggle.self="onLogToggle">
    <summary class="log-heading">Song log ({{ entries.length }})</summary>
    <div class="log-top">
      <span>Pick a song to see its show's openings and endings.</span>
      <button type="button" class="log-link" @click="downloadSongLog(entries)">Export songs</button>
    </div>
    <ol>
      <li v-for="entry in entries" :key="keyOf(entry)" :class="{ scored: entry.scored }">
        <button type="button" class="log-row" :aria-expanded="openKey === keyOf(entry)" @click="toggleSong(entry)">
          <span class="log-num">{{ entry.number }}</span>
          <span class="log-info">
            <strong>{{ entry.anime || "Hidden" }}</strong>
            <small>{{ [entry.song, entry.artist].filter(Boolean).join(" - ") }}</small>
          </span>
          <span class="log-arrow" aria-hidden="true">{{ openKey === keyOf(entry) ? "▾" : "▸" }}</span>
        </button>
        <PartySongScorers class="log-scorers" :scorers="entry.scorers" :my-id="myId" />
        <div v-if="openKey === keyOf(entry)" class="log-detail">
          <template v-if="details[keyOf(entry)]">
            <p v-if="details[keyOf(entry)]!.answer.animeRomaji !== entry.anime">{{ details[keyOf(entry)]!.answer.animeRomaji }}</p>
            <p v-if="details[keyOf(entry)]!.answer.slot">Played: <strong>{{ formatThemeSlotLabel(details[keyOf(entry)]!.answer.slot) }}</strong></p>
            <p v-if="revealFactLine(details[keyOf(entry)]!.answer.facts)">{{ revealFactLine(details[keyOf(entry)]!.answer.facts) }}</p>
            <PartyThemeHistory v-if="details[keyOf(entry)]!.history" :shows="details[keyOf(entry)]!.history!" past />
            <p v-else>The host is keeping this song's details hidden.</p>
          </template>
          <p v-else-if="failed === keyOf(entry)" role="alert">
            Couldn't load this song. <button type="button" class="log-link" @click="load(entry)">Try again</button>
          </p>
          <p v-else role="status">Looking up its openings and endings...</p>
        </div>
      </li>
    </ol>
  </details>
</template>

<style scoped>
.log-empty {
  margin: 0;
  color: var(--muted);
}

.log-heading {
  padding: 10px 0;
  font-size: 1rem;
  font-weight: 700;
  cursor: pointer;
}

.log-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 14px;
  margin-bottom: 8px;
  color: var(--muted);
  font-size: 14px;
}

.log-link {
  padding: 0;
  border: none;
  background: none;
  color: var(--accent-secondary);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.song-log ol {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.song-log ol > li {
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
}

.song-log ol > li.scored {
  outline: 2px solid var(--pass);
}

.log-row {
  width: 100%;
  min-height: 48px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border: none;
  background: none;
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.log-num {
  min-width: 1.5em;
  color: var(--muted);
}

.log-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow-wrap: anywhere;
}

.log-info small,
.log-arrow {
  color: var(--muted);
}

.log-scorers {
  padding: 0 10px 10px calc(1.5em + 20px);
}

.log-detail {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 4px 12px 12px;
  font-size: 14px;
}

.log-detail > p {
  margin: 0;
  color: var(--muted);
}

.log-detail strong {
  color: var(--text);
}
</style>
