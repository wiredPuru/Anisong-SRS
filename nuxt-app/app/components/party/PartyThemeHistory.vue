<script setup lang="ts">
import type { PartyHistoryShow, PartyHistoryTheme } from "~/composables/usePartyDisplay";
import type { QueuePosition } from "~/composables/usePartyQueueAdd";
import { historyRowKey, type PartyHistoryAdd, splitHistory, versionChoices, versionsLabel } from "~/utils/partyThemeHistory";

const props = defineProps<{
  shows: PartyHistoryShow[];
  // Host only: rows can be queued. Phones show the plain list.
  queueable?: boolean;
  initialGroup?: "current" | "other" | null;
  busy?: boolean;
  note?: string | null;
  // Looking back at a song that is over.
  past?: boolean;
  // The display: nobody there can open a group, so all of them are.
  unfolded?: boolean;
  // Study and Listen: a click on a row opens it, filling the `row` slot under it.
  openable?: boolean;
  openRow?: string | null;
}>();
const emit = defineEmits<{ add: [song: PartyHistoryAdd, position: QueuePosition]; open: [row: string] }>();
defineSlots<{ row?(props: { show: PartyHistoryShow; theme: PartyHistoryTheme }): unknown }>();

const canOpen = (show: PartyHistoryShow, theme: PartyHistoryTheme) => Boolean(props.openable && historyRowKey(show, theme));
const isOpen = (show: PartyHistoryShow, theme: PartyHistoryTheme) => canOpen(show, theme) && historyRowKey(show, theme) === props.openRow;
function openTheme(show: PartyHistoryShow, theme: PartyHistoryTheme) {
  const row = historyRowKey(show, theme);
  if (props.openable && row) emit("open", row);
}

const rowKey = (group: string, show: number, row: number) => `${group}-${show}-${row}`;
const versions = ref<Record<string, number>>({});
const lastAdded = ref<string | null>(null);

// The song on screen can only be queued again as one of its other versions.
const canQueue = (show: PartyHistoryShow, theme: PartyHistoryTheme) =>
  props.queueable && show.aniListId !== null && (theme.match !== "playing" || versionChoices(theme.versions).length > 0);

function add(key: string, show: PartyHistoryShow, theme: PartyHistoryTheme, position: QueuePosition) {
  if (show.aniListId === null) return;
  lastAdded.value = key;
  emit("add", { aniListId: show.aniListId, slot: theme.slot, song: theme.song, version: versions.value[key] ?? null, exactSlot: theme.slotMatters }, position);
}

function pickVersion(key: string, value: string) {
  const { [key]: _previous, ...rest } = versions.value;
  versions.value = value ? { ...rest, [key]: Number(value) } : rest;
}

// A group the open row is in is unfolded too.
const parts = computed(() => splitHistory(props.shows).map((group) => ({
  ...group,
  open: props.queueable ? props.initialGroup === group.id : group.open || group.shows.some((show) => show.themes.some((theme) => isOpen(show, theme))),
})));
</script>

<template>
  <section class="history" aria-label="Openings and endings">
    <details v-for="group in parts" :key="group.id" class="history-group" :class="{ unfolded }" :open="unfolded || group.open">
      <summary>{{ queueable && group.id === 'current' ? 'Openings and endings' : group.label }}</summary>
      <template v-for="(show, index) in group.shows" :key="index">
        <p v-if="group.id === 'other'" class="history-show">{{ show.title }}<span v-if="show.year"> ({{ show.year }})</span></p>
        <ul class="history-list">
          <li v-for="(theme, row) in show.themes" :key="row" class="history-row" :class="[theme.match, { 'row-clickable': canOpen(show, theme) }]" @click="openTheme(show, theme)">
            <span class="history-slot">{{ formatThemeSlotLabel(theme.slot) }}</span>
            <span class="history-text">
              <button v-if="canOpen(show, theme)" type="button" class="history-song history-open" :aria-expanded="isOpen(show, theme)" @click.stop="openTheme(show, theme)">{{ theme.song }}</button>
              <span v-else class="history-song">{{ theme.song }}</span>
              <small><span class="history-artist">{{ theme.artist }}</span>{{ theme.artist && versionsLabel(theme.versions) ? " · " : "" }}{{ versionsLabel(theme.versions) }}</small>
            </span>
            <span v-if="theme.match" class="history-tag">{{ theme.match === "playing" ? (past ? "Played" : "Playing") : "Same song" }}</span>
            <span v-if="theme.library" class="history-library">{{ theme.library === "saved" ? "Downloaded" : "In library" }}</span>
            <span v-if="canQueue(show, theme)" class="history-actions">
              <select
                v-if="versionChoices(theme.versions).length"
                :aria-label="`Version of ${theme.song}`"
                @change="pickVersion(rowKey(group.id, index, row), ($event.target as HTMLSelectElement).value)"
              >
                <option value="">{{ theme.match === "playing" ? "Version" : "Any" }}</option>
                <option v-for="choice in versionChoices(theme.versions)" :key="choice.value" :value="choice.value">{{ choice.label }}</option>
              </select>
              <button
                v-for="position in (['next', 'end'] as const)"
                :key="position"
                type="button"
                :disabled="busy || (theme.match === 'playing' && !versions[rowKey(group.id, index, row)])"
                :title="position === 'next' ? 'Play this right after the current song' : 'Add to the end of the queue'"
                :aria-label="`${position === 'next' ? 'Cue next' : 'Add to queue'}: ${theme.song}`"
                @click="add(rowKey(group.id, index, row), show, theme, position)"
              >
                {{ position === "next" ? "Next" : "Add" }}
              </button>
            </span>
            <span v-if="queueable && lastAdded === rowKey(group.id, index, row)" class="history-note" role="status">{{ busy ? "Finding the clip..." : note }}</span>
            <div v-if="isOpen(show, theme)" class="history-detail" @click.stop>
              <slot name="row" :show="show" :theme="theme" />
            </div>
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
  font-size: var(--history-size, 14px);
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

.history-group.unfolded summary {
  list-style: none;
}

.history-group.unfolded summary::-webkit-details-marker {
  display: none;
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
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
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
  flex: 1 1 130px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.history-song {
  font-weight: 700;
}

.history-open {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font-family: inherit;
  font-size: inherit;
  text-align: left;
  cursor: pointer;
}

.history-library {
  flex: none;
  color: var(--accent-secondary);
  font-size: 0.86em;
  font-weight: 700;
}

.history-detail {
  flex-basis: 100%;
  min-width: 0;
}

.history-text small {
  display: block;
  color: var(--muted);
  font-size: 0.86em;
}

.history-tag {
  flex: none;
  color: var(--pass);
  font-size: 0.86em;
  font-weight: 700;
}

.history-actions {
  display: flex;
  flex: none;
  gap: 5px;
  margin-left: auto;
}

.history-actions button,
.history-actions select {
  padding: 3px 10px;
  border: 1px solid var(--accent-secondary);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--accent-secondary);
  font: 700 12px var(--font-sans);
  cursor: pointer;
}

.history-actions select {
  padding: 3px 4px;
  border-color: var(--border);
  color: var(--text);
}

.history-actions button:disabled {
  opacity: 0.45;
  cursor: default;
}

.history-note {
  flex-basis: 100%;
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
}
</style>
