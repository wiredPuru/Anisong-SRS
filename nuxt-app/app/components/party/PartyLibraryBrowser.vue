<script setup lang="ts">
import type { PartyHostState } from "~/composables/usePartyHost";
import type { LibraryGroupRow, LibraryView } from "~/composables/usePartyLibraryList";
import type { QueuePosition } from "~/composables/usePartyQueueAdd";
import type { DeckScopeType } from "~/utils/scopePick";
import { countActiveFilters, EMPTY_STUDY_FILTERS, filtersQueryValue, type StudyFilters } from "~/utils/studyFilters";

const props = defineProps<{ open: boolean; state: PartyHostState }>();
const emit = defineEmits<{ close: [] }>();

const TABS: { view: LibraryView; label: string; search: string }[] = [
  { view: "artist", label: "Artists", search: "Search artists..." },
  { view: "anime", label: "Anime", search: "Search anime..." },
  { view: "created", label: "Decks", search: "Search decks..." },
  { view: "songs", label: "Songs", search: "Search by song, artist or anime..." },
];
const SEARCH_DELAY_MS = 250;

const view = ref<LibraryView>("artist");
const query = ref("");
const opened = ref<{ type: DeckScopeType; row: LibraryGroupRow } | null>(null);
const openedQuery = ref("");

const filters = ref<StudyFilters>(structuredClone(EMPTY_STUDY_FILTERS));
const filterText = computed(() => filtersQueryValue(filters.value));
const filterCount = computed(() => countActiveFilters(filters.value));

const tabList = usePartyLibraryList(() => ({ view: view.value, group: null, q: query.value, filters: filterText.value }));
const openedList = usePartyLibraryList(() => ({
  view: "songs",
  group: opened.value && { type: opened.value.type, id: opened.value.row.id },
  q: openedQuery.value,
  filters: filterText.value,
}));
const { busy, note, upcomingIds, currentId, place, addCards, addGroup, downloads, downloadCard } = usePartyQueueAdd(() => props.state);

const searchPlaceholder = computed(() => (opened.value ? `Search in ${opened.value.row.label}...` : TABS.find((tab) => tab.view === view.value)!.search));
const shownTotal = computed(() => {
  const list = opened.value ? openedList : tabList;
  if (list.failed || (list.loading && !list.total)) return "";
  const noun = opened.value || view.value === "songs" ? "song" : { artist: "artist", anime: "anime", created: "deck" }[view.value];
  return `${list.total} ${noun}${list.total === 1 || noun === "anime" ? "" : "s"}`;
});

let debounce: ReturnType<typeof setTimeout> | undefined;
function onSearch() {
  clearTimeout(debounce);
  const list = opened.value ? openedList : tabList;
  debounce = setTimeout(() => void list.reload(), SEARCH_DELAY_MS);
}

function selectTab(next: LibraryView) {
  clearTimeout(debounce);
  opened.value = null;
  note.value = null;
  if (next === view.value) return;
  view.value = next;
  query.value = "";
  tabList.clear();
  void tabList.reload();
}

const tabListEl = useTemplateRef<HTMLElement>("tabListEl");
let tabScroll = 0;

function openRow(row: LibraryGroupRow) {
  if (view.value === "songs") return;
  clearTimeout(debounce);
  tabScroll = tabListEl.value?.querySelector(".list")?.scrollTop ?? 0;
  opened.value = { type: view.value, row };
  openedQuery.value = "";
  note.value = null;
  openedList.clear();
  void openedList.reload();
}

// The tab's rows stay mounted but hidden, and a hidden list can lose its scroll.
async function goBack() {
  clearTimeout(debounce);
  opened.value = null;
  note.value = null;
  await nextTick();
  tabListEl.value?.querySelector(".list")?.scrollTo(0, tabScroll);
}

const PICK_MAX = 500;
const ticks = ref(new Map<string, { type: LibraryView; id: number; label: string }>());
const isTicked = (type: LibraryView, id: number) => ticks.value.has(`${type}:${id}`);

function toggleTick(type: LibraryView, id: number, label: string) {
  const key = `${type}:${id}`;
  const next = new Map(ticks.value);
  if (!next.delete(key)) next.set(key, { type, id, label });
  ticks.value = next;
}

async function addTicked(position: QueuePosition) {
  const chosen = [...ticks.value.values()];
  const label = chosen.length === 1 ? chosen[0]!.label : null;
  const added = await place(label, position, async () => {
    const { cardIds } = await $fetch<{ cardIds: number[] }>("/api/party/host/library/pick", {
      method: "POST",
      body: { picks: chosen.map(({ type, id }) => ({ type: type === "songs" ? "song" : type, id })), filters: filterText.value },
    });
    if (!cardIds.length) return {};
    return $fetch<{ loaded?: number; moved?: number }>("/api/party/host/command", {
      method: "POST",
      body: { type: "load", cardIds, append: true, position },
    });
  });
  if (added) ticks.value = new Map();
}

const filtersOpen = ref(false);
// Both windows close on Escape through window listeners, so the key that closes
// the filters must not also reach this dialog's.
let filtersClosing = false;
function closeFilters() {
  filtersOpen.value = false;
  filtersClosing = true;
  setTimeout(() => (filtersClosing = false), 0);
}
function onDialogClose() {
  if (!filtersOpen.value && !filtersClosing) emit("close");
}

function setFilters(next: StudyFilters) {
  filters.value = next;
  closeFilters();
  note.value = null;
  tabScroll = 0;
  void tabList.reload();
  if (opened.value) void openedList.reload();
}

function saveClip(cardId: number) {
  void downloadCard(cardId, () => {
    for (const row of [...tabList.songs, ...openedList.songs]) if (row.cardId === cardId) row.downloaded = true;
  });
}

// The panel's hotkeys listen on window; without this a Space on a button here
// would play or pause the game. Escape still reaches the dialog.
function keepKeys(event: KeyboardEvent) {
  if (event.key !== "Escape") event.stopPropagation();
}

const searchBox = useTemplateRef<HTMLInputElement>("searchBox");
watch(() => props.open, async (open) => {
  if (!open) return;
  if (!tabList.total && !tabList.loading) void tabList.reload();
  await nextTick();
  if (window.matchMedia("(hover: hover)").matches) searchBox.value?.focus();
});
onBeforeUnmount(() => clearTimeout(debounce));
</script>

<template>
  <PartyHostDialog :open="open" title="Browse library" wide @close="onDialogClose">
    <div class="library" @keydown="keepKeys">
      <div class="tabs" role="group" aria-label="What to browse">
        <button
          v-for="tab in TABS"
          :key="tab.view"
          type="button"
          class="tab"
          :class="{ on: view === tab.view }"
          :aria-pressed="view === tab.view"
          @click="selectTab(tab.view)"
        >{{ tab.label }}</button>
      </div>

      <div v-if="opened" class="opened-head">
        <button type="button" class="back" @click="goBack">← Back</button>
        <h3 class="opened-name">{{ opened.row.label }}</h3>
        <button type="button" class="back" :disabled="busy" @click="addGroup(opened.type, opened.row, 'next', filterText)">Cue all next</button>
        <button type="button" class="back" :disabled="busy" @click="addGroup(opened.type, opened.row, 'end', filterText)">Add all</button>
      </div>

      <div class="search-line">
        <input
          v-if="opened"
          v-model="openedQuery"
          type="search"
          class="search"
          :placeholder="searchPlaceholder"
          :aria-label="searchPlaceholder"
          autocomplete="off"
          @input="onSearch"
        />
        <input
          v-else
          ref="searchBox"
          v-model="query"
          type="search"
          class="search"
          :placeholder="searchPlaceholder"
          :aria-label="searchPlaceholder"
          autocomplete="off"
          @input="onSearch"
        />
        <button type="button" class="back" :class="{ active: filterCount > 0 }" @click="filtersOpen = true">Filters<template v-if="filterCount"> ({{ filterCount }})</template></button>
      </div>
      <p class="note" role="status">{{ note ?? shownTotal }}</p>

      <div v-show="!opened" ref="tabListEl" class="pane">
        <PartyLibraryList
          :view="view"
          :groups="tabList.groups"
          :songs="tabList.songs"
          :loading="tabList.loading"
          :failed="tabList.failed"
          :searched="query.trim() !== '' || filterCount > 0"
          :busy="busy"
          :current-id="currentId"
          :upcoming-ids="upcomingIds"
          :downloads="downloads"
          :is-ticked="isTicked"
          @tick="toggleTick"
          @open="openRow"
          @add-group="(row, position) => view !== 'songs' && addGroup(view, row, position, filterText)"
          @add-song="(row, position) => addCards([row.cardId], position, row.songTitle)"
          @download="saveClip"
          @more="tabList.loadMore"
          @retry="tabList.retry"
        />
      </div>
      <div v-if="opened" class="pane">
        <PartyLibraryList
          view="songs"
          :groups="[]"
          :songs="openedList.songs"
          :loading="openedList.loading"
          :failed="openedList.failed"
          :searched="openedQuery.trim() !== '' || filterCount > 0"
          :busy="busy"
          :current-id="currentId"
          :upcoming-ids="upcomingIds"
          :downloads="downloads"
          :is-ticked="isTicked"
          @tick="toggleTick"
          @add-song="(row, position) => addCards([row.cardId], position, row.songTitle)"
          @download="saveClip"
          @more="openedList.loadMore"
          @retry="openedList.retry"
        />
      </div>

      <div v-if="ticks.size" class="tick-bar">
        <span class="tick-count">{{ ticks.size }} ticked</span>
        <button type="button" class="back" @click="ticks = new Map()">Clear</button>
        <button type="button" class="back" :disabled="busy || ticks.size > PICK_MAX" @click="addTicked('next')">Cue next</button>
        <button type="button" class="back primary" :disabled="busy || ticks.size > PICK_MAX" @click="addTicked('end')">Add selected</button>
        <p v-if="ticks.size > PICK_MAX" class="tick-limit">Tick {{ PICK_MAX }} or fewer to add them.</p>
      </div>
    </div>
  </PartyHostDialog>

  <StudyFiltersModal
    :open="filtersOpen"
    :filters="filters"
    api-base="/api/party/host"
    title="Library filters"
    hint="Lists and their song counts show only songs matching every filter."
    @close="closeFilters"
    @apply="setFilters"
  />
</template>

<style scoped>
/* A fixed height, so the pop-up does not jump as searches change the row count. */
.library {
  height: min(720px, calc(100vh - 130px));
  display: flex;
  flex-direction: column;
  gap: 10px;
  /* Room for the focus ring, which the dialog's scroll box would clip. */
  padding: 0 3px;
}

.tabs {
  flex: none;
  display: flex;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-sunken);
}

.tab {
  flex: 1;
  padding: 8px 6px;
  border: none;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--muted);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.tab.on {
  background: var(--accent);
  color: var(--accent-ink);
}

.opened-head {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.opened-name {
  flex: 1;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  font-family: var(--font-display);
  font-size: 17px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.back {
  padding: 6px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-raised);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.back:hover:not(:disabled) {
  border-color: var(--accent);
}

.back:disabled {
  opacity: 0.4;
  cursor: default;
}

.back.active {
  border-color: var(--accent);
  color: var(--accent);
}

.back.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
}

.search-line {
  flex: none;
  display: flex;
  gap: 8px;
}

.tick-bar {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.tick-count {
  flex: 1 0 auto;
  font-weight: 700;
  white-space: nowrap;
}

.tick-limit {
  flex-basis: 100%;
  margin: 0;
  color: var(--fail);
  font-size: 13px;
}

.search {
  flex: 1;
  min-width: 0;
  padding: 9px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-raised);
  color: var(--text);
  font: inherit;
}

.note {
  flex: none;
  min-height: 1.4em;
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.pane {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
</style>
