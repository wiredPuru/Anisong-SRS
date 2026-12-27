<script setup lang="ts">
import type { PartyHistoryShow } from "~/composables/usePartyDisplay";
import type { PartyLogEntry, PartyPhoneAnswer, PartySongScorer } from "~/composables/usePartyPlayer";
import { MARK_ICONS } from "~/utils/partyMarks";
import { revealFactLine } from "~/utils/partyRevealFacts";
import { signedPoints } from "~/utils/partyRoundPoints";
import { downloadFile, songLogFileName, songLogToCsv } from "~/utils/partySongExport";

const props = defineProps<{ entries: PartyLogEntry[]; myId: number | null }>();

const PART_LABELS = { wrongBuzz: "Wrong buzz", other: "Points" };
type Part = PartySongScorer["parts"][number];
const partIcon = ({ mark }: Part) => (mark === "wrongBuzz" || mark === "other" ? null : MARK_ICONS[mark].icon);
const partLabel = ({ mark }: Part) => (mark === "wrongBuzz" || mark === "other" ? PART_LABELS[mark] : MARK_ICONS[mark].label);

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
    details.value[key] = await $fetch<SongDetail>("/api/party/player/song", { query: { number: entry.number } });
  } catch {
    if (openKey.value === key) failed.value = key;
  }
}

function exportSongs() {
  const url = URL.createObjectURL(new Blob([`\uFEFF${songLogToCsv(props.entries)}`], { type: "text/csv;charset=utf-8" }));
  downloadFile(url, songLogFileName(new Date()));
  URL.revokeObjectURL(url);
}
</script>

<template>
  <p v-if="!entries.length" class="log-empty">Songs show up here once they've played.</p>
  <details v-else class="song-log" :open="logOpen" @toggle.self="onLogToggle">
    <summary class="log-heading">Song log ({{ entries.length }})</summary>
    <div class="log-top">
      <span>Pick a song to see its show's openings and endings.</span>
      <button type="button" class="log-link" @click="exportSongs">Export songs</button>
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
        <ul v-if="entry.scorers.length" class="log-scorers" aria-label="Points on this song">
          <li v-for="scorer in entry.scorers" :key="scorer.id" :class="{ me: scorer.id === myId }">
            <span v-for="part in scorer.parts" :key="part.mark" class="log-part" :class="{ minus: part.points < 0 }">
              <PartyIcon v-if="partIcon(part)" :name="partIcon(part)!" />
              {{ signedPoints(part.points) }} {{ partLabel(part) }}
            </span>
            <span class="log-who">{{ scorer.name }}{{ scorer.id === myId ? " (you)" : "" }}</span>
          </li>
        </ul>
        <p v-else class="log-nobody">Nobody got points</p>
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

.log-scorers,
.log-nobody {
  margin: 0;
  padding: 0 10px 10px calc(1.5em + 20px);
  font-size: 14px;
}

.log-nobody {
  color: var(--muted);
}

.log-scorers {
  display: flex;
  flex-direction: column;
  gap: 6px;
  list-style: none;
}

.log-scorers li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
}

.log-part {
  display: inline-flex;
  align-items: center;
  gap: 0.3em;
  padding: 0.1em 0.5em;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--pass) 22%, var(--surface));
  font-weight: 700;
  white-space: nowrap;
}

.log-part.minus {
  background: color-mix(in srgb, var(--fail) 26%, var(--surface));
}

.log-who {
  min-width: 0;
  overflow-wrap: anywhere;
}

.me .log-who {
  color: var(--accent);
  font-weight: 700;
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
