<script setup lang="ts">
import type { PartyHostState } from "~/composables/usePartyHost";
import type { LibraryGroupRow, LibraryView } from "~/composables/usePartyLibraryList";
import type { DeckScopeType } from "~/utils/scopePick";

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

const tabList = usePartyLibraryList(() => ({ view: view.value, group: null, q: query.value }));
const openedList = usePartyLibraryList(() => ({
  view: "songs",
  group: opened.value && { type: opened.value.type, id: opened.value.row.id },
  q: openedQuery.value,
}));
const { busy, note, upcomingIds, currentId, addCards, addGroup, downloads, downloadCard } = usePartyQueueAdd(() => props.state);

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
  <PartyHostDialog :open="open" title="Browse library" wide @close="emit('close')">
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
        <button type="button" class="back" :disabled="busy" @click="addGroup(opened.type, opened.row, 'next')">Cue all next</button>
        <button type="button" class="back" :disabled="busy" @click="addGroup(opened.type, opened.row, 'end')">Add all</button>
      </div>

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
      <p class="note" role="status">{{ note ?? shownTotal }}</p>

      <div v-show="!opened" ref="tabListEl" class="pane">
        <PartyLibraryList
          :view="view"
          :groups="tabList.groups"
          :songs="tabList.songs"
          :loading="tabList.loading"
          :failed="tabList.failed"
          :searched="query.trim() !== ''"
          :busy="busy"
          :current-id="currentId"
          :upcoming-ids="upcomingIds"
          :downloads="downloads"
          @open="openRow"
          @add-group="(row, position) => view !== 'songs' && addGroup(view, row, position)"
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
          :searched="openedQuery.trim() !== ''"
          :busy="busy"
          :current-id="currentId"
          :upcoming-ids="upcomingIds"
          :downloads="downloads"
          @add-song="(row, position) => addCards([row.cardId], position, row.songTitle)"
          @download="saveClip"
          @more="openedList.loadMore"
          @retry="openedList.retry"
        />
      </div>
    </div>
  </PartyHostDialog>
</template>

<style scoped>
/* A fixed height, so the pop-up does not jump as searches change the row count. */
.library {
  height: min(720px, calc(100vh - 130px));
  display: flex;
  flex-direction: column;
  gap: 10px;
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

.search {
  flex: none;
  width: 100%;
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
