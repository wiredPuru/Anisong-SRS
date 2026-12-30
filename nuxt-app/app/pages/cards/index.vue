<script setup lang="ts">
import { AUDIO_FIRST_STYLE_OPTIONS, type AudioFirstStyle } from "~/utils/audioFirst";
import { CARD_STATUSES, CARD_STATUS_LABELS, isCardStatus, type CardStatus } from "~/utils/cardStatus";
import { describeLibraryFilter, EMPTY_LIBRARY_FILTER, libraryFilterActive, libraryQuery, type LibraryFilter } from "~/utils/libraryFilter";
interface CardWithDetails {
  id: number;
  songId: number;
  localVideoPath: string | null;
  localAudioPath: string | null;
  animethemesVideoUrl: string | null;
  animethemesAudioUrl: string | null;
  notes: string | null;
  suspended: boolean;
  known: boolean;
  audioFirst: boolean;
  audioFirstStyle: AudioFirstStyle;
  status: "new" | "learning" | "known" | "suspended";
  box: number;
  nextReviewAt: string;
  createdAt: string;
  songTitle: string;
  themeSlot: string;
  artistId: number;
  artistName: string;
  animeId: number;
  animeAniListId: number;
  animeAnimethemesSlug: string | null;
  animethemesVideoSlug: string | null;
  animeTitleEnglish: string;
  animeTitleRomaji: string;
  animeTitleNative: string;
  animeCoverImageUrl: string | null;
}

interface ManualDeck {
  id: number;
  name: string;
  createdAt: string;
  cardCount: number;
}

const importPanelOpen = ref(false);
const importAniListUsername = ref("");
const importMalUsername = ref("");
const { offlineMode } = useNetworkMode();
const listImport = useCompletedListImport();
const { loading: importLoading, results: importResults } = listImport;
const importBlankHint = ref(false);
const importAniListError = computed(() => listImport.sources.aniList.error);
const importMalError = computed(() => listImport.sources.mal.error);
// An upstream outage gets its own line: the provider's own message ("... is
// temporarily unavailable") reads like an app fault and leaves the user with
// nothing to do next.
const importAniListOutage = computed(() => listImport.sources.aniList.unavailable);
const importMalOutage = computed(() => listImport.sources.mal.unavailable);
// Results and errors outlive the form, so the panel stays while any are showing.
const showImportPanel = computed(
  () =>
    importPanelOpen.value ||
    importBlankHint.value ||
    importResults.value !== null ||
    Object.values(listImport.sources).some((source) => source.status !== "idle"),
);
const importSummary = computed(() => {
  if (importResults.value === null) return null;
  return {
    aniList: listImport.sources.aniList.status === "done" ? listImport.sources.aniList.results.length : null,
    mal: listImport.sources.mal.status === "done" ? listImport.sources.mal.results.length : null,
    total: importResults.value.length,
  };
});

async function runImport() {
  if (offlineMode.value === true) return;
  const aniList = importAniListUsername.value.trim();
  const mal = importMalUsername.value.trim();
  importBlankHint.value = !aniList && !mal;
  if (importBlankHint.value) return;
  await listImport.run({ aniList, mal });
}

const importSummaryText = computed(() => {
  const summary = importSummary.value;
  if (!summary) return "";

  const parts: string[] = [];
  if (summary.aniList !== null) parts.push(`${summary.aniList} from AniList`);
  if (summary.mal !== null) parts.push(`${summary.mal} from MyAnimeList`);

  const perSource = parts.length ? ` (${parts.join(", ")})` : "";
  const deduped = parts.length > 1 ? " Duplicates across both lists are shown once." : "";
  return `Found ${summary.total} anime${perSource}.${deduped}`;
});

const searchInput = ref("");
const searchQuery = ref("");
let searchDebounce: ReturnType<typeof setTimeout> | null = null;

function onSearchInput() {
  if (searchDebounce) clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => {
    searchQuery.value = searchInput.value.trim();
  }, 250);
}

const RESULT_TABS = [
  { key: "cards", label: "Your cards" },
  { key: "anime", label: "Anime" },
  { key: "songs", label: "Songs" },
  { key: "artists", label: "Artists" },
] as const;
type ResultTab = (typeof RESULT_TABS)[number]["key"];

const resultTab = ref<ResultTab>("cards");
const listPaneRef = ref<HTMLElement | null>(null);
const tabScroll: Partial<Record<ResultTab, number>> = {};
const showResultTabs = computed(() => searchQuery.value.length >= 2);
const activeResultTab = computed<ResultTab>(() => (showResultTabs.value ? resultTab.value : "cards"));

async function selectResultTab(next: ResultTab) {
  if (next === resultTab.value) return;
  const pane = listPaneRef.value;
  if (pane) tabScroll[resultTab.value] = pane.scrollTop;
  resultTab.value = next;
  await nextTick();
  if (pane) pane.scrollTop = tabScroll[next] ?? 0;
}

const route = useRoute();

function applyQueryParam(raw: unknown) {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const next = typeof value === "string" ? value : "";
  searchInput.value = next;
  searchQuery.value = next.trim();
}

// Seeded synchronously here, above the searchQuery watcher, so arriving at
// /cards?q=x loads once from onMounted rather than racing a second fetch.
// The watcher below covers navigating to /cards?q=x while already on /cards
// (the nav bar is on every page), which never remounts this component.
applyQueryParam(route.query.q);

watch(() => route.query.q, applyQueryParam);

const missingAnimeThemesMatch = ref(false);

function applyMissingAnimeThemesParam(raw: unknown) {
  const value = Array.isArray(raw) ? raw[0] : raw;
  missingAnimeThemesMatch.value = value === "1";
}

applyMissingAnimeThemesParam(route.query.missingAnimeThemes);

watch(() => route.query.missingAnimeThemes, applyMissingAnimeThemesParam);

const statusFilter = ref<CardStatus | "">("");

// `?suspended=1` predates the Status filter and still seeds it.
function applyStatusParam() {
  const first = (raw: unknown) => (Array.isArray(raw) ? raw[0] : raw);
  const status = first(route.query.status);
  if (isCardStatus(status)) statusFilter.value = status;
  else statusFilter.value = first(route.query.suspended) === "1" ? "suspended" : "";
}

applyStatusParam();

watch(() => [route.query.status, route.query.suspended], applyStatusParam);

const cards = ref<CardWithDetails[]>([]);
const initialPending = ref(true);
const initialError = ref(false);
const browseOpen = ref(false);
// Session only, like the page's own toggles are not in the URL: it narrows the
// list to what "Search my library" in the Browse modal asked for.
const libraryFilter = ref<LibraryFilter>({ filters: structuredClone(EMPTY_LIBRARY_FILTER.filters), downloadedOnly: false });
const libraryActive = computed(() => libraryFilterActive(libraryFilter.value));
const libraryDescription = computed(() => describeLibraryFilter(libraryFilter.value));

function applyLibraryFilter(filter: LibraryFilter) {
  libraryFilter.value = filter;
}

function clearLibraryFilter() {
  libraryFilter.value = { filters: structuredClone(EMPTY_LIBRARY_FILTER.filters), downloadedOnly: false };
}

// One query for the list, "load more", and "Delete all matching", so a filter
// can never apply to one of them and not the others.
function matchQuery() {
  return {
    q: searchQuery.value || undefined,
    missingAnimeThemes: missingAnimeThemesMatch.value ? "1" : undefined,
    status: statusFilter.value || undefined,
    ...libraryQuery(libraryFilter.value),
  };
}
// A run may have created a deck, and added cards to one.
function onBrowseImported() {
  void loadFirstPage();
  void refreshManualDecks();
  void refreshMemberships();
}
const nextPage = ref(1);
const totalPages = ref(1);
const totalCards = ref(0);
const loadingMore = ref(false);
const sentinelRef = ref<HTMLElement | null>(null);
let observer: IntersectionObserver | null = null;

const loadFirstPageRequests = createLatestRequest();
onScopeDispose(loadFirstPageRequests.invalidate);

async function loadFirstPage(options: { quiet?: boolean } = {}) {
  const isCurrent = loadFirstPageRequests.start();
  if (!options.quiet) initialPending.value = true;
  initialError.value = false;
  try {
    const res = await $fetch<{ cards: CardWithDetails[]; page: number; totalPages: number; total: number }>("/api/cards", {
      query: { page: 1, ...matchQuery() },
    });
    if (!isCurrent()) return;
    cards.value = res.cards;
    nextPage.value = 2;
    totalPages.value = res.totalPages;
    totalCards.value = res.total;
  } catch (error) {
    if (isCurrent() && options.quiet) throw error;
    if (isCurrent()) initialError.value = true;
  } finally {
    if (isCurrent()) initialPending.value = false;
  }
}

async function loadMore() {
  if (loadingMore.value || nextPage.value > totalPages.value) return;
  loadingMore.value = true;
  try {
    const res = await $fetch<{ cards: CardWithDetails[]; page: number; totalPages: number; total: number }>("/api/cards", {
      query: { page: nextPage.value, ...matchQuery() },
    });
    cards.value.push(...res.cards);
    nextPage.value += 1;
    totalPages.value = res.totalPages;
    totalCards.value = res.total;
  } finally {
    loadingMore.value = false;
  }
}

function replaceCard(updated: CardWithDetails) {
  if (statusFilter.value && updated.status !== statusFilter.value) {
    dropCardsFromList([updated.id]);
    return;
  }
  const idx = cards.value.findIndex((c) => c.id === updated.id);
  if (idx !== -1) cards.value[idx] = updated;
}

// Describes the active filter(s) for the "Delete all N matching" confirm
// label, since searchQuery alone can't describe a toggle-only filter.
const matchingFilterDescription = computed(() => {
  const parts: string[] = [];
  if (searchQuery.value) parts.push(`matching "${searchQuery.value}"`);
  if (missingAnimeThemesMatch.value) parts.push("with no AnimeThemes.moe match");
  if (statusFilter.value) parts.push(`that are ${CARD_STATUS_LABELS[statusFilter.value].toLowerCase()}`);
  if (libraryActive.value) parts.push(`in the library filter (${libraryDescription.value.toLowerCase()})`);
  return parts.join(" ");
});

watch([searchQuery, missingAnimeThemesMatch, statusFilter, libraryFilter], () => {
  clearChecked();
  confirmingDeleteMatching.value = false;
  confirmingKnownMatching.value = false;
  loadFirstPage();
});

watch(sentinelRef, (el, oldEl) => {
  if (oldEl) observer?.unobserve(oldEl);
  if (el) observer?.observe(el);
});

onMounted(() => {
  observer = new IntersectionObserver((entries) => {
    if (entries[0]?.isIntersecting) loadMore();
  });
  loadFirstPage();
});

onUnmounted(() => {
  observer?.disconnect();
});

const { data: mediaLibraryData } = await useFetch<{
  libraryPaths: string[];
  defaultDownloadFolder: string | null;
  playbackMode: "auto" | "audioOnly";
  autoDownload: boolean;
  clipSource: "anisongdb" | "both" | "animethemes";
}>("/api/media-library");
const hasDefaultDownloadFolder = computed(() => Boolean(mediaLibraryData.value?.defaultDownloadFolder));
const audioOnly = computed(() => mediaLibraryData.value?.playbackMode === "audioOnly");
const autoDownload = computed(() => mediaLibraryData.value?.autoDownload ?? false);
const clipSource = computed(() => mediaLibraryData.value?.clipSource ?? "anisongdb");

const { data: manualDecksData, refresh: refreshManualDecks } = await useFetch<{ decks: ManualDeck[] }>("/api/decks", {
  query: { type: "created" },
});
const manualDecks = computed(() => manualDecksData.value?.decks ?? []);

function onDeckCreated(deck: { id: number; name: string }) {
  manualDecksData.value = { decks: [...manualDecks.value, deck] };
}

const { data: membershipsData, refresh: refreshMemberships } = await useFetch<{
  memberships: Record<number, number[]>;
}>("/api/decks/memberships");

const togglingMembership = reactive<Record<string, boolean>>({});
const deckToggleError = ref<string | null>(null);

async function toggleDeckMembership(cardId: number, deckId: number, checked: boolean) {
  const key = `${cardId}-${deckId}`;
  deckToggleError.value = null;
  togglingMembership[key] = true;
  try {
    await $fetch("/api/decks/cards", {
      method: checked ? "POST" : "DELETE",
      body: { deckId, cardId },
    });
  } catch (err) {
    deckToggleError.value = extractErrorMessage(err, "Failed to update deck membership.");
  } finally {
    await refreshMemberships();
    togglingMembership[key] = false;
  }
}

const {
  containerRef: cardsBodyRef,
  width: inspectorWidth,
  dragging: inspectorDragging,
  onPointerDown: onResizerPointerDown,
  reset: resetInspectorWidth,
} = useResizablePane();

// The inspector rail's subject. Held as an id rather than the card object so
// a list refresh (edit, download, delete) re-resolves to the fresh row
// instead of pinning a stale copy.
const selectedId = ref<number | null>(null);
const selectedCard = computed(() => cards.value.find((c) => c.id === selectedId.value) ?? null);

// Multi-select for bulk actions, separate from selectedId (the inspector's
// single subject). Replaced rather than mutated so Vue sees each change.
const checkedIds = ref<Set<number>>(new Set());
let lastCheckedId: number | null = null;

const loadedIds = computed(() => cards.value.map((c) => c.id));
const headerCheckState = computed(() => selectionState(checkedIds.value, loadedIds.value));

// A shift-click applies the clicked box's new state to the whole range, the
// way file managers do, rather than toggling each row in it individually.
function onRowCheckClick(id: number, event: MouseEvent) {
  const turnOn = !checkedIds.value.has(id);
  const range = event.shiftKey ? rangeIds(loadedIds.value, lastCheckedId, id) : [id];
  const next = new Set(checkedIds.value);
  for (const rowId of range) {
    if (turnOn) next.add(rowId);
    else next.delete(rowId);
  }
  checkedIds.value = next;
  lastCheckedId = id;
}

function toggleCheckAllLoaded() {
  const next = new Set(checkedIds.value);
  const clearing = headerCheckState.value === "all";
  for (const id of loadedIds.value) {
    if (clearing) next.delete(id);
    else next.add(id);
  }
  checkedIds.value = next;
}

function clearChecked() {
  checkedIds.value = new Set();
  lastCheckedId = null;
}

// Mirrors BULK_DELETE_MAX in server/utils/cardDelete.ts, which rejects larger batches.
const BULK_DELETE_MAX = 500;
// Mirrors BULK_DECK_ADD_MAX in server/utils/deckMembership.ts.
const BULK_DECK_ADD_MAX = 500;
const confirmingBulkDelete = ref(false);
const bulkDeleting = ref(false);
const bulkDeleteError = ref<string | null>(null);

watch(checkedIds, (ids) => {
  if (ids.size === 0) confirmingBulkDelete.value = false;
});

// Removes rows that no longer belong in the list: deleted, or no longer in the
// status the Status filter is showing.
function dropCardsFromList(ids: readonly number[]) {
  const gone = new Set(ids);
  const before = cards.value.length;
  cards.value = cards.value.filter((c) => !gone.has(c.id));
  totalCards.value = Math.max(0, totalCards.value - (before - cards.value.length));
  if (selectedId.value !== null && gone.has(selectedId.value)) selectedId.value = null;
  checkedIds.value = new Set([...checkedIds.value].filter((id) => !gone.has(id)));
}

// Batches run one after another so a failure stops cleanly: every card already
// removed leaves the list, and the rest stay selected to retry.
async function deleteSelected(ids: readonly number[]) {
  bulkDeleting.value = true;
  bulkDeleteError.value = null;
  try {
    for (const batch of chunkIds(ids, BULK_DELETE_MAX)) {
      const result = await $fetch<{ deleted: number[]; notFound: number[] }>("/api/cards", {
        method: "DELETE",
        body: { ids: batch },
      });
      dropCardsFromList([...result.deleted, ...result.notFound]);
    }
    confirmingBulkDelete.value = false;
  } catch (err) {
    bulkDeleteError.value = extractErrorMessage(err, "Failed to delete cards.");
    confirmingBulkDelete.value = false;
  } finally {
    bulkDeleting.value = false;
    await refreshMemberships();
  }
  // Deleted rows shift every later page's offset, and an emptied list hides the
  // infinite-scroll sentinel, so unloaded cards would otherwise read as "No cards".
  if (totalCards.value > cards.value.length) await loadFirstPage();
}

// Adding to a deck keeps the selection: the cards still exist afterwards, so the
// same set can go straight into a second deck without re-ticking every row.
const addToDeckId = ref<number | null>(null);
const addingToDeck = ref(false);
const addToDeckError = ref<string | null>(null);
const addToDeckNotice = ref<string | null>(null);

watch(checkedIds, (ids) => {
  if (ids.size === 0) addToDeckNotice.value = null;
});

async function addSelectedToDeck() {
  const deckId = addToDeckId.value;
  const ids = [...checkedIds.value];
  if (deckId === null || !ids.length) return;

  addingToDeck.value = true;
  addToDeckError.value = null;
  addToDeckNotice.value = null;
  let added = 0;
  try {
    for (const batch of chunkIds(ids, BULK_DECK_ADD_MAX)) {
      const result = await $fetch<{ added: number[]; notFound: number[] }>("/api/decks/cards", {
        method: "POST",
        body: { deckId, cardIds: batch },
      });
      added += result.added.length;
    }
    const name = manualDecks.value.find((d) => d.id === deckId)?.name ?? "the deck";
    addToDeckNotice.value = `Added ${added} ${added === 1 ? "card" : "cards"} to ${name}.`;
  } catch (err) {
    addToDeckError.value = extractErrorMessage(err, "Failed to add cards to deck.");
  } finally {
    addingToDeck.value = false;
    // The inspector's DeckMembershipPanel reads this map, so it would show stale
    // checkboxes for a card that just joined a deck.
    await refreshMemberships();
  }
}

const bulkFlagging = ref(false);
const bulkFlagError = ref<string | null>(null);

type CardFlag = "suspended" | "known" | "audioFirst";

const FLAG_ENDPOINT: Record<CardFlag, string> = {
  suspended: "/api/cards/suspend",
  known: "/api/cards/known",
  audioFirst: "/api/cards/audio-first",
};
const FLAG_FAILURE: Record<CardFlag, [string, string]> = {
  suspended: ["Failed to suspend cards.", "Failed to unsuspend cards."],
  known: ["Failed to mark cards as known.", "Failed to mark cards as unknown."],
  audioFirst: ["Failed to mark cards as audio first.", "Failed to unmark audio first."],
};

// Applies a flag to one batch and reconciles the loaded rows. The server's
// statuses decide each row, since unsetting a flag lands on New or Learning
// depending on review history the client does not hold.
async function applyFlag(flag: CardFlag, value: boolean, batch: number[]) {
  if (flag === "audioFirst") {
    await applyAudioFirst(value, batch);
    return;
  }
  const result = await $fetch<{ updated: number; notFound: number[]; statuses: Record<number, CardStatus> }>(
    FLAG_ENDPOINT[flag],
    { method: "POST", body: { ids: batch, [flag]: value } },
  );
  const missing = new Set(result.notFound);
  const leaving = batch.filter((id) => {
    const status = result.statuses[id];
    return missing.has(id) || (statusFilter.value !== "" && status !== statusFilter.value);
  });
  cards.value = cards.value.map((c) => {
    const status = result.statuses[c.id];
    if (!status) return c;
    return { ...c, status, suspended: status === "suspended", known: status === "known" };
  });
  dropCardsFromList(leaving);
}

// Marking applies the bar's chosen style; unmarking keeps each card's stored style.
const bulkAudioFirstStyle = ref<AudioFirstStyle>("blind");

// Audio first changes no status, so rows only leave the list when the card is gone.
async function applyAudioFirst(value: boolean, batch: number[]) {
  const style = value ? bulkAudioFirstStyle.value : undefined;
  const result = await $fetch<{ updated: number; notFound: number[] }>(FLAG_ENDPOINT.audioFirst, {
    method: "POST",
    body: style ? { ids: batch, audioFirst: value, style } : { ids: batch, audioFirst: value },
  });
  const missing = new Set(result.notFound);
  const changed = new Set(batch.filter((id) => !missing.has(id)));
  cards.value = cards.value.map((c) =>
    changed.has(c.id) ? { ...c, audioFirst: value, ...(style ? { audioFirstStyle: style } : {}) } : c,
  );
  dropCardsFromList(result.notFound);
}

// Same batching as bulk delete: rows already updated stay updated and leave the
// selection, so a failure leaves only the unfinished cards selected to retry.
async function setSelectedFlag(flag: CardFlag, value: boolean) {
  bulkFlagging.value = true;
  bulkFlagError.value = null;
  const dropsRows = flag !== "audioFirst" && statusFilter.value !== "";
  try {
    for (const batch of chunkIds([...checkedIds.value], BULK_DELETE_MAX)) {
      await applyFlag(flag, value, batch);
      const processed = new Set(batch);
      checkedIds.value = new Set([...checkedIds.value].filter((id) => !processed.has(id)));
    }
  } catch (err) {
    bulkFlagError.value = extractErrorMessage(err, FLAG_FAILURE[flag][value ? 0 : 1]);
  } finally {
    bulkFlagging.value = false;
  }
  // As after a bulk delete: dropped rows shift later page offsets.
  if (dropsRows && totalCards.value > cards.value.length) await loadFirstPage();
}

const confirmingKnownMatching = ref(false);

// Ids are fetched at Confirm time so cards infinite scroll never loaded are
// included. The list reloads afterwards, since the filter may no longer match.
async function markAllMatchingKnown() {
  bulkFlagError.value = null;
  bulkFlagging.value = true;
  try {
    const { ids } = await $fetch<{ ids: number[] }>("/api/cards/ids", { query: matchQuery() });
    for (const batch of chunkIds(ids, BULK_DELETE_MAX)) {
      await $fetch("/api/cards/known", { method: "POST", body: { ids: batch, known: true } });
    }
  } catch (err) {
    bulkFlagError.value = extractErrorMessage(err, FLAG_FAILURE.known[0]);
  } finally {
    bulkFlagging.value = false;
    confirmingKnownMatching.value = false;
  }
  clearChecked();
  await loadFirstPage();
}

const confirmingDeleteMatching = ref(false);

// Ids are fetched at Confirm time so cards infinite scroll never loaded are
// included.
async function deleteAllMatching() {
  bulkDeleteError.value = null;
  bulkDeleting.value = true;
  let ids: number[];
  try {
    ids = (
      await $fetch<{ ids: number[] }>("/api/cards/ids", { query: matchQuery() })
    ).ids;
  } catch (err) {
    bulkDeleteError.value = extractErrorMessage(err, "Failed to find matching cards.");
    bulkDeleting.value = false;
    confirmingDeleteMatching.value = false;
    return;
  }
  await deleteSelected(ids);
  confirmingDeleteMatching.value = false;
}

function selectCard(id: number) {
  selectedId.value = selectedId.value === id ? null : id;
}

// Shared by the nav bar's global search hand-off and the three add-candidate
// groups' "Preview" buttons - a card previewed from either path may not be on
// the currently loaded page, so it is spliced to the front instead of
// silently ignored. The inspector rail is the one preview surface for cards
// in the library; nothing on this page opens CardPreviewModal.
function previewInInspector(card: CardWithDetails) {
  if (!cards.value.some((c) => c.id === card.id)) cards.value.unshift(card);
  selectedId.value = card.id;
}

const pendingCardPreview = useState<CardWithDetails | null>("pendingCardPreview", () => null);
// NavBar's global search hands a card over to be shown here. The inspector
// replaced the preview modal for cards in the library, so select it in the
// rail instead of opening an overlay. The card may not be on the loaded page,
// so it is spliced to the front when missing rather than silently ignored.
watch(
  pendingCardPreview,
  (card) => {
    if (!card) return;
    previewInInspector(card);
    pendingCardPreview.value = null;
  },
  { immediate: true },
);
</script>

<template>
  <main class="cards">
    <CardBrowseModal
      :open="browseOpen"
      :applied="libraryFilter"
      @close="browseOpen = false"
      @imported="onBrowseImported"
      @show-library="applyLibraryFilter"
    />
    <header class="cards-header">
      <div class="header-title">
        <h1>Cards</h1>
        <span class="header-count">{{ totalCards }} total</span>
      </div>
      <div class="search-area">
        <input
          v-model="searchInput"
          type="text"
          placeholder="Search to find or add a card..."
          class="search-input"
          @input="onSearchInput"
        />
        <div class="search-chips">
          <button type="button" class="browse-btn" @click="browseOpen = true">Browse by filters</button>
          <button
            type="button"
            class="filter-toggle"
            :class="{ active: missingAnimeThemesMatch }"
            :aria-pressed="missingAnimeThemesMatch"
            @click="missingAnimeThemesMatch = !missingAnimeThemesMatch"
          >
            No AnimeThemes match
          </button>
          <select v-model="statusFilter" class="status-select" :class="{ active: statusFilter }" aria-label="Filter by status">
            <option value="">All statuses</option>
            <option v-for="status in CARD_STATUSES" :key="status" :value="status">{{ CARD_STATUS_LABELS[status] }}</option>
          </select>
        </div>
        <span v-if="libraryActive" class="library-chip">
          Library filter: {{ libraryDescription }}
          <button type="button" class="library-chip-clear" aria-label="Clear library filter" @click="clearLibraryFilter">&times;</button>
        </span>
      </div>
      <button
        type="button"
        class="import-toggle"
        :class="{ active: importPanelOpen }"
        :aria-expanded="importPanelOpen"
        @click="importPanelOpen = !importPanelOpen"
      >
        Import list
      </button>
    </header>

    <div v-if="showImportPanel" class="import-panel">
      <OfflineNotice v-if="importPanelOpen && offlineMode === true" message="Importing a list needs online mode." />
      <div v-else-if="importPanelOpen" class="import-form">
        <input v-model="importAniListUsername" type="text" placeholder="AniList username" class="import-input" />
        <input v-model="importMalUsername" type="text" placeholder="MyAnimeList username" class="import-input" />
        <button type="button" class="import-btn" :disabled="importLoading" @click="runImport">
          {{ importLoading ? "Importing..." : "Import" }}
        </button>
      </div>
      <p v-if="importBlankHint" class="import-status">Enter an AniList or MyAnimeList username first.</p>
      <template v-for="(source, provider) in listImport.sources" :key="provider">
        <p v-if="source.status === 'pending'" class="import-status">
          <ActivityStatus
            :label="`Fetching your ${source.label} Completed list`"
            :request-key="provider"
            :progress="listImport.activities[provider].progress.value"
            :revision="listImport.activities[provider].revision.value"
          />
        </p>
        <p v-else-if="source.status === 'done'" class="import-status" role="status">
          {{ source.label }} complete: {{ source.results.length }} anime found.
        </p>
      </template>
      <p v-if="importAniListOutage" class="inline-error">
        AniList's API is down at their end, so Completed lists can't be fetched right now.
        Import from MyAnimeList instead - searching and adding anime are unaffected.
      </p>
      <p v-else-if="importAniListError" class="inline-error">AniList: {{ importAniListError }}</p>
      <p v-if="importMalOutage" class="inline-error">
        MyAnimeList isn't responding right now, so Completed lists can't be fetched.
        Searching and adding anime are unaffected.
      </p>
      <p v-else-if="importMalError" class="inline-error">MyAnimeList: {{ importMalError }}</p>
      <template v-if="importResults !== null">
        <p v-if="importResults.length" class="import-status">{{ importSummaryText }}</p>
        <p v-else-if="!importLoading && !importAniListError && !importMalError" class="import-status">
          No completed anime found. That list may be empty, or set to private.
        </p>
        <CardImportListResults
          v-if="importResults.length"
          :results="importResults"
          :has-default-download-folder="hasDefaultDownloadFolder"
          @refresh="loadFirstPage"
          @preview="previewInInspector"
          @updated="replaceCard"
        />
      </template>
    </div>

    <div
      ref="cardsBodyRef"
      class="cards-body"
      :class="{ resizing: inspectorDragging, 'has-selection': selectedCard !== null }"
      :style="{ '--inspector-width': `${inspectorWidth}px` }"
    >
      <div ref="listPaneRef" class="list-pane">
        <div v-if="showResultTabs" class="result-tabs tab-seg" role="tablist" aria-label="Search result types">
          <button
            v-for="tab in RESULT_TABS"
            :key="tab.key"
            type="button"
            role="tab"
            class="tab-seg-btn"
            :class="{ active: resultTab === tab.key }"
            :aria-selected="resultTab === tab.key"
            @click="selectResultTab(tab.key)"
          >
            {{ tab.label }}<template v-if="tab.key === 'cards' && !initialPending && !initialError"> ({{ totalCards }})</template>
          </button>
        </div>

        <div v-show="activeResultTab === 'cards'">
        <div v-if="initialPending" class="state">
          <MascotState pose="laptop">
            <ActivityStatus :request-key="`${searchQuery}|${missingAnimeThemesMatch}|${statusFilter}|${libraryDescription}`" label="Loading your cards" />
          </MascotState>
        </div>
        <div v-else-if="initialError" class="state state-error">
          <MascotState pose="slump">Couldn't load cards. Try refreshing.</MascotState>
        </div>
        <template v-else>
          <div
            v-if="(searchQuery || missingAnimeThemesMatch || statusFilter || libraryActive) && totalCards > 0 && !checkedIds.size && !bulkDeleteError"
            class="selection-bar selection-bar-matching"
          >
            <span class="selection-count">{{ totalCards }} matching</span>
            <button
              v-if="!confirmingDeleteMatching && !confirmingKnownMatching && statusFilter !== 'known'"
              type="button"
              class="selection-clear-btn"
              :disabled="bulkDeleting || bulkFlagging"
              @click="confirmingKnownMatching = true"
            >
              Mark all {{ totalCards }} matching known
            </button>
            <template v-if="confirmingKnownMatching">
              <span class="confirm-label">
                Mark all {{ totalCards }} {{ totalCards === 1 ? "card" : "cards" }} {{ matchingFilterDescription }} as
                known? They leave Study, and any that are suspended stop being suspended. Schedules are not changed.
              </span>
              <button type="button" class="confirm-btn" :disabled="bulkFlagging" @click="markAllMatchingKnown">
                {{ bulkFlagging ? "Marking..." : "Confirm" }}
              </button>
              <button
                type="button"
                class="selection-clear-btn"
                :disabled="bulkFlagging"
                @click="confirmingKnownMatching = false"
              >
                Cancel
              </button>
            </template>
            <button
              v-else-if="!confirmingDeleteMatching"
              type="button"
              class="remove-btn"
              :disabled="bulkDeleting || bulkFlagging"
              @click="confirmingDeleteMatching = true"
            >
              Delete all {{ totalCards }} matching
            </button>
            <template v-else>
              <span class="confirm-label">
                Delete all {{ totalCards }} {{ totalCards === 1 ? "card" : "cards" }} {{ matchingFilterDescription }}?
                This also removes their downloaded files.
              </span>
              <button type="button" class="confirm-btn" :disabled="bulkDeleting" @click="deleteAllMatching">
                {{ bulkDeleting ? "Deleting..." : "Confirm" }}
              </button>
              <button
                type="button"
                class="selection-clear-btn"
                :disabled="bulkDeleting"
                @click="confirmingDeleteMatching = false"
              >
                Cancel
              </button>
            </template>
          </div>
          <div v-if="checkedIds.size || bulkDeleteError || bulkFlagError" class="selection-bar">
            <span class="selection-count">{{ checkedIds.size }} selected</span>
            <div v-if="!confirmingBulkDelete" class="selection-actions">
              <template v-if="manualDecks.length">
                <select
                  v-model="addToDeckId"
                  class="deck-select"
                  aria-label="Deck to add the selected cards to"
                  :disabled="addingToDeck || bulkDeleting"
                >
                  <option :value="null">Add to deck...</option>
                  <option v-for="d in manualDecks" :key="d.id" :value="d.id">{{ d.name }}</option>
                </select>
                <button
                  type="button"
                  class="selection-clear-btn"
                  :disabled="addToDeckId === null || addingToDeck || bulkDeleting"
                  @click="addSelectedToDeck"
                >
                  {{ addingToDeck ? "Adding..." : "Add to deck" }}
                </button>
              </template>
              <span v-else class="deck-hint">
                No manual decks yet - <NuxtLink to="/decks?type=created">create one on the Decks page</NuxtLink>.
              </span>
              <button
                type="button"
                class="selection-clear-btn"
                :disabled="!checkedIds.size || bulkDeleting || addingToDeck || bulkFlagging"
                @click="setSelectedFlag('suspended', true)"
              >
                {{ bulkFlagging ? "Updating..." : "Suspend" }}
              </button>
              <button
                type="button"
                class="selection-clear-btn"
                :disabled="!checkedIds.size || bulkDeleting || addingToDeck || bulkFlagging"
                @click="setSelectedFlag('suspended', false)"
              >
                Unsuspend
              </button>
              <button
                type="button"
                class="selection-clear-btn"
                :disabled="!checkedIds.size || bulkDeleting || addingToDeck || bulkFlagging"
                @click="setSelectedFlag('known', true)"
              >
                Mark known
              </button>
              <button
                type="button"
                class="selection-clear-btn"
                :disabled="!checkedIds.size || bulkDeleting || addingToDeck || bulkFlagging"
                @click="setSelectedFlag('known', false)"
              >
                Mark unknown
              </button>
              <select
                v-model="bulkAudioFirstStyle"
                class="deck-select"
                aria-label="How Study hides the picture of cards marked audio first"
                :disabled="bulkDeleting || addingToDeck || bulkFlagging"
              >
                <option v-for="option in AUDIO_FIRST_STYLE_OPTIONS" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
              <button
                type="button"
                class="selection-clear-btn"
                :disabled="!checkedIds.size || bulkDeleting || addingToDeck || bulkFlagging"
                @click="setSelectedFlag('audioFirst', true)"
              >
                Audio first
              </button>
              <button
                type="button"
                class="selection-clear-btn"
                :disabled="!checkedIds.size || bulkDeleting || addingToDeck || bulkFlagging"
                @click="setSelectedFlag('audioFirst', false)"
              >
                Not audio first
              </button>
              <button
                type="button"
                class="selection-clear-btn"
                :disabled="bulkDeleting || addingToDeck || bulkFlagging"
                @click="clearChecked"
              >
                Clear selection
              </button>
              <button
                type="button"
                class="remove-btn"
                :disabled="!checkedIds.size || bulkDeleting || addingToDeck"
                @click="confirmingBulkDelete = true"
              >
                Delete
              </button>
            </div>
            <template v-else>
              <span class="confirm-label">
                Delete {{ checkedIds.size }} {{ checkedIds.size === 1 ? "card" : "cards" }}? This also removes their
                downloaded files.
              </span>
              <button
                type="button"
                class="confirm-btn"
                :disabled="bulkDeleting"
                @click="deleteSelected([...checkedIds])"
              >
                {{ bulkDeleting ? "Deleting..." : "Confirm" }}
              </button>
              <button
                type="button"
                class="selection-clear-btn"
                :disabled="bulkDeleting"
                @click="confirmingBulkDelete = false"
              >
                Cancel
              </button>
            </template>
            <p v-if="bulkDeleteError" class="edit-error selection-error">{{ bulkDeleteError }}</p>
            <p v-if="bulkFlagError" class="edit-error selection-error">{{ bulkFlagError }}</p>
            <p v-if="addToDeckError" class="edit-error selection-error">{{ addToDeckError }}</p>
            <p v-else-if="addToDeckNotice" class="selection-notice">{{ addToDeckNotice }}</p>
          </div>
          <CardTable
            v-if="cards.length"
            :cards="cards"
            :selected-id="selectedId"
            :checked-ids="checkedIds"
            @select="selectCard"
            @check-click="onRowCheckClick"
            @toggle-all="toggleCheckAllLoaded"
          />
          <div v-else-if="searchQuery" class="state">
            <MascotState pose="surprised">No cards match "{{ searchQuery }}".</MascotState>
          </div>
          <div v-else-if="libraryActive" class="state">
            <MascotState pose="surprised">No cards match the library filter.</MascotState>
          </div>
          <div v-else-if="statusFilter" class="state">
            <MascotState pose="clap">No {{ CARD_STATUS_LABELS[statusFilter].toLowerCase() }} cards.</MascotState>
          </div>
          <div v-else-if="missingAnimeThemesMatch" class="state">
            <MascotState pose="clap">No cards without an AnimeThemes.moe match.</MascotState>
          </div>
          <p v-else class="state state-empty">
            <MascotKai pose="laptop" />
            <span>No cards yet. Search above to find and add one.</span>
          </p>
          <div v-if="cards.length" ref="sentinelRef" class="scroll-sentinel">
            <span v-if="loadingMore" class="loading-more">
              <ActivityStatus label="Loading more cards" />
            </span>
          </div>
        </template>
        </div>

        <CardAddAnimeResults
          :query="searchQuery"
          :active="activeResultTab === 'anime'"
          :has-default-download-folder="hasDefaultDownloadFolder"
          @refresh="loadFirstPage"
          @preview="previewInInspector"
          @updated="replaceCard"
        />

        <CardAddSongResults
          :query="searchQuery"
          :active="activeResultTab === 'songs'"
          :has-default-download-folder="hasDefaultDownloadFolder"
          @refresh="loadFirstPage"
          @preview="previewInInspector"
          @updated="replaceCard"
        />

        <CardAddArtistResults
          :query="searchQuery"
          :active="activeResultTab === 'artists'"
          :has-default-download-folder="hasDefaultDownloadFolder"
          @refresh="loadFirstPage"
          @preview="previewInInspector"
          @updated="replaceCard"
        />
      </div>

      <div
        class="pane-resizer"
        :class="{ dragging: inspectorDragging }"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize card details panel"
        @pointerdown="onResizerPointerDown"
        @dblclick="resetInspectorWidth"
      />

      <aside class="inspector">
        <button v-if="selectedCard" type="button" class="inspector-back" @click="selectedId = null">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          Cards
        </button>
        <CardInspector
          :card="selectedCard"
          :audio-only="audioOnly"
          :has-default-download-folder="hasDefaultDownloadFolder"
          :auto-download="autoDownload"
          :clip-source="clipSource"
          :manual-decks="manualDecks"
          :memberships="membershipsData?.memberships ?? {}"
          :toggling-membership="togglingMembership"
          :membership-error="deckToggleError"
          @updated="replaceCard"
          :reload-metadata="() => loadFirstPage({ quiet: true })"
          @deleted="dropCardsFromList([$event])"
          @toggle-deck="toggleDeckMembership"
          @deck-created="onDeckCreated"
        />
      </aside>
    </div>
  </main>
</template>

<style scoped>
/* Fills the content column, like /study after 50b. */
.cards {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* The side columns never go below their content: a plain 1fr let the
   search column take everything under about 1320px of window, sliding the
   search box over the title. */
.cards-header {
  flex: none;
  display: grid;
  grid-template-columns: minmax(max-content, 1fr) minmax(0, 900px) minmax(max-content, 1fr);
  align-items: center;
  gap: 20px;
  min-height: var(--header-height);
  padding: 16px 28px;
  background: var(--surface-sunken);
  border-bottom: 1px solid var(--border);
}

.header-title {
  display: flex;
  align-items: baseline;
  gap: 12px;
  min-width: 0;
}

h1 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 400;
  line-height: 1;
}

.header-count {
  font-size: 13px;
  color: var(--faint);
  white-space: nowrap;
}

/* Two panes edge to edge; the inspector's own left border separates them,
   so there is no gap. */
.cards-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 0 var(--inspector-width, 400px);
  align-items: stretch;
}

.cards-body.resizing {
  cursor: col-resize;
  user-select: none;
}

/* Zero-width grid column; the hit area straddles the inspector's border so
   the layout doesn't shift by the handle's width. */
.pane-resizer {
  position: relative;
  z-index: 1;
  width: 9px;
  margin-left: -4px;
  cursor: col-resize;
  touch-action: none;
}

.pane-resizer::after {
  content: "";
  position: absolute;
  inset: 0 3px;
  background: transparent;
  transition: background 0.15s;
}

.pane-resizer:hover::after,
.pane-resizer.dragging::after {
  background: var(--accent-fill, var(--accent));
}

.list-pane {
  min-width: 0;
  overflow-y: auto;
  padding: 16px 20px 24px;
}

.result-tabs {
  width: fit-content;
  margin-bottom: 16px;
}

.tab-seg {
  display: flex;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--surface);
}

.tab-seg-btn {
  padding: 8px 16px;
  border: none;
  border-left: 1px solid var(--border);
  background: transparent;
  color: var(--muted);
  font-family: var(--font-sans);
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
}

.tab-seg-btn:first-child {
  border-left: none;
}

.tab-seg-btn.active {
  background: color-mix(in srgb, var(--accent) 14%, var(--surface));
  color: var(--accent);
}

.inspector {
  min-width: 0;
  overflow-y: auto;
  background: var(--surface-sunken);
  border-left: 1px solid var(--border);
}

.import-panel {
  margin: 16px 24px;
}

.import-toggle {
  justify-self: end;
  padding: 8px 16px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--outline);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.import-toggle:hover,
.import-toggle:focus-visible,
.import-toggle.active {
  border-color: var(--accent);
  color: var(--accent);
}

.import-form {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.import-input {
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
}

.import-input:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: var(--shadow-accent);
}

.import-btn {
  padding: 8px 18px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent);
  background: transparent;
  color: var(--accent);
  font-family: var(--font-sans);
  font-weight: 700;
  cursor: pointer;
}

.import-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.inline-error {
  margin: 8px 0 0;
  color: var(--fail);
  font-size: 13px;
}

.import-status {
  margin: 10px 0 0;
  color: var(--muted);
  font-size: 13px;
}

.import-status-hint {
  color: var(--faint);
}

.search-area {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.search-input {
  display: block;
  width: 100%;
  flex: 1 1 260px;
  min-width: 0;
  margin: 0;
  padding: 9px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 15px;
  box-sizing: border-box;
}

.search-input:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: var(--shadow-accent);
}

/* Groups that only become boxes on a phone, where each turns into a strip
   that scrolls sideways. */
.search-chips,
.selection-actions {
  display: contents;
}

.inspector-back {
  display: none;
}

.browse-btn,
.filter-toggle {
  flex: none;
  padding: 8px 15px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--outline);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.browse-btn:hover,
.browse-btn:focus-visible,
.filter-toggle:hover {
  border-color: var(--accent);
  color: var(--accent);
}

/* A toggle that is on gets a tint as well as the accent edge, so it reads
   apart from Browse by filters, which is an action rather than a state. */
.filter-toggle.active {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, var(--surface));
  color: var(--accent);
}

.filter-toggle.active::before {
  content: "✓ ";
}

.library-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
  padding: 6px 6px 6px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent);
  color: var(--accent);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  box-shadow: 0 0 14px var(--accent-glow);
}

.library-chip-clear {
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.library-chip-clear:hover,
.library-chip-clear:focus-visible {
  background: var(--accent-glow);
}

.state {
  padding: 16px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--muted);
}

.state-empty {
  display: flex;
  align-items: center;
  gap: 16px;
}

.state a {
  color: var(--accent);
}

.state-error {
  color: var(--fail);
  border-color: var(--fail);
}

.selection-bar {
  position: sticky;
  top: -16px;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: -16px -20px 12px;
  padding: 12px 20px;
  background: var(--bg);
  border-bottom: 1px solid var(--border);
}

.selection-count {
  font-weight: 700;
  color: var(--accent-secondary);
  margin-right: auto;
}

.selection-clear-btn {
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  font-family: var(--font-sans);
  font-weight: 700;
  cursor: pointer;
}

.confirm-label {
  color: var(--fail);
  font-size: 13px;
  font-weight: 700;
}

.confirm-btn {
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  border: none;
  background: var(--fail);
  color: var(--fail-ink);
  font-family: var(--font-sans);
  font-weight: 700;
  cursor: pointer;
}

.selection-bar button:disabled {
  opacity: 0.5;
  cursor: default;
}

.selection-error {
  flex-basis: 100%;
}

.selection-notice {
  flex-basis: 100%;
  margin: 0;
  color: var(--pass);
  font-size: 13px;
  font-weight: 700;
}

.status-select,
.deck-select {
  padding: 6px 12px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-weight: 700;
}

.status-select {
  flex: none;
  font-size: 13px;
}

.status-select.active {
  border-color: var(--accent);
  color: var(--accent);
}

.deck-select:disabled {
  opacity: 0.5;
  cursor: default;
}

.deck-hint {
  color: var(--muted);
  font-size: 13px;
}

.deck-hint a {
  color: var(--accent);
}

.remove-btn {
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--fail);
  background: transparent;
  color: var(--fail);
  font-family: var(--font-sans);
  font-weight: 700;
  cursor: pointer;
}

.edit-error {
  margin: 0;
  color: var(--fail);
  font-size: 13px;
}

/* 50h: same breakpoint and stacking pattern as .study-grid. Placed last so
   it wins the source-order tiebreak over the earlier same-specificity base
   rules above. */
@media (max-width: 820px) {
  .cards-header {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 10px 12px;
    min-height: 0;
    padding: 12px 12px 10px;
  }

  .import-toggle {
    grid-column: 2;
    grid-row: 1;
    padding: 6px 14px;
    font-size: 12px;
  }

  .search-area {
    grid-column: 1 / -1;
    grid-row: 2;
  }

  .search-input {
    flex-basis: 100%;
  }

  /* Bleeds to the screen edges so the chips scroll out from under them. */
  .search-chips {
    display: flex;
    flex: 1 1 100%;
    gap: 6px;
    min-width: 0;
    margin: 0 -12px;
    padding: 0 12px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .search-chips::-webkit-scrollbar {
    display: none;
  }

  .browse-btn,
  .filter-toggle,
  .status-select {
    padding: 6px 12px;
    font-size: 12px;
  }

  .library-chip {
    max-width: 100%;
    white-space: normal;
  }

  .import-panel {
    margin: 12px;
  }

  .cards-body {
    grid-template-columns: 1fr;
  }

  .pane-resizer {
    display: none;
  }

  /* The document scrolls on a phone. A pane that kept its own overflow
     would still be the scroller a sticky bar measures against, and since it
     never scrolls, the bar would never stick. */
  .list-pane {
    overflow: visible;
    padding: 12px 12px 20px;
  }

  .selection-bar {
    top: env(safe-area-inset-top, 0px);
    gap: 8px;
    margin: -12px -12px 10px;
    padding: 8px 12px;
  }

  .selection-bar-matching {
    position: static;
  }

  .selection-bar button,
  .selection-bar select {
    font-size: 12px;
  }

  /* The selected bar stays one row tall however many actions it holds. */
  .selection-actions {
    display: flex;
    flex: 1 1 0;
    gap: 6px;
    min-width: 0;
    margin-right: -12px;
    padding-right: 12px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .selection-actions::-webkit-scrollbar {
    display: none;
  }

  .selection-actions > * {
    flex: none;
  }

  /* A select is as wide as its longest option, here a deck name. */
  .selection-actions .deck-select {
    max-width: 150px;
  }

  .selection-count {
    margin-right: 0;
    white-space: nowrap;
  }

  /* A selected card opens as a full page over the list, above everything
     but the tab bar, and Back returns to the list where it was left. */
  .inspector {
    display: none;
    border-left: none;
  }

  .cards-body.has-selection .inspector {
    position: fixed;
    inset: 0 0 var(--tabbar-space);
    z-index: calc(var(--z-chrome) - 1);
    display: block;
    padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) 0 env(safe-area-inset-left, 0px);
    background: var(--bg);
    overscroll-behavior: contain;
  }

  /* An expanded player covers the whole screen, tab bar included, which it
     cannot do from inside a sheet that sits below the bar. */
  .cards-body.has-selection .inspector:has(.player-card.expanded) {
    z-index: var(--z-immersive);
  }

  .inspector-back {
    position: sticky;
    top: 0;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 4px;
    width: 100%;
    padding: 12px 14px;
    border: 0;
    border-bottom: 1px solid var(--border);
    background: var(--bg);
    color: var(--accent);
    font-family: var(--font-sans);
    font-size: 15px;
    font-weight: 700;
    text-align: left;
    cursor: pointer;
  }
}
</style>
