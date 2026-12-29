<script setup lang="ts">
import type { AudioFirstStyle } from "~/utils/audioFirst";
import { isOfflineModeError } from "~/utils/networkMode";
import { networkImageSrc } from "~/utils/networkImage";
import { coverInitial, coverTint } from "~/utils/coverFallback";
import type { GradingCategory, GradingCriterion } from "~/utils/criterionGrading";
import type { CopyCardsResult } from "~/components/deck/DeckCopyCardsModal.vue";

interface ArtistDeck {
  id: number;
  name: string;
  cardCount: number;
  passRate: number | null;
  dueCount: number;
  inMyDecks: boolean;
}

interface AnimeDeck {
  id: number;
  titleEnglish: string;
  titleRomaji: string;
  coverImageUrl: string | null;
  cardCount: number;
  passRate: number | null;
  dueCount: number;
  inMyDecks: boolean;
}

interface ManualDeck {
  id: number;
  name: string;
  createdAt: string;
  gradingCriterion: GradingCriterion;
  cardCount: number;
  passRate: number | null;
  imageUrl: string | null;
  dueCount: number;
  inMyDecks: boolean;
}

type DeckType = "artist" | "anime" | "created";

interface DeckItem {
  id: number;
  label: string;
  sublabel: string | null;
  coverImageUrl: string | null;
  cardCount: number;
  passRate: number | null;
  dueCount: number;
  inMyDecks: boolean;
  // Only created decks store one; null for artist and anime decks.
  criterion: GradingCriterion | null;
}

interface DeckCard {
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

interface AniListResult {
  aniListId: number;
  titleRomaji: string;
  titleEnglish: string | null;
  titleNative: string | null;
}

const route = useRoute();
const router = useRouter();

const activeType = computed<DeckType>(() => {
  if (route.query.type === "anime") return "anime";
  if (route.query.type === "created") return "created";
  return "artist";
});

const selectedId = computed<number | null>(() => {
  const raw = route.query.id;
  if (typeof raw !== "string") return null;
  const id = Number(raw);
  return Number.isFinite(id) ? id : null;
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

const searchPlaceholder = computed(() => {
  if (activeType.value === "artist") return "Search artists...";
  if (activeType.value === "anime") return "Search anime titles...";
  return "Search deck names...";
});

const rawDecks = ref<(ArtistDeck | AnimeDeck | ManualDeck)[]>([]);
const initialPending = ref(true);
const initialError = ref(false);
const nextPage = ref(1);
const totalPages = ref(1);
const loadingMore = ref(false);
const sentinelRef = ref<HTMLElement | null>(null);
let observer: IntersectionObserver | null = null;

const loadFirstPageRequests = createLatestRequest();
onScopeDispose(loadFirstPageRequests.invalidate);

async function loadFirstPage() {
  const isCurrent = loadFirstPageRequests.start();
  initialPending.value = true;
  initialError.value = false;
  try {
    const res = await $fetch<{
      decks: ArtistDeck[] | AnimeDeck[] | ManualDeck[];
      page: number;
      totalPages: number;
    }>("/api/decks", { query: { type: activeType.value, page: 1, q: searchQuery.value || undefined } });
    if (!isCurrent()) return;
    rawDecks.value = res.decks;
    nextPage.value = 2;
    totalPages.value = res.totalPages;
  } catch {
    if (isCurrent()) initialError.value = true;
  } finally {
    if (isCurrent()) initialPending.value = false;
  }
}

async function loadMoreDecks() {
  if (loadingMore.value || nextPage.value > totalPages.value) return;
  loadingMore.value = true;
  try {
    const res = await $fetch<{
      decks: ArtistDeck[] | AnimeDeck[] | ManualDeck[];
      page: number;
      totalPages: number;
    }>("/api/decks", { query: { type: activeType.value, page: nextPage.value, q: searchQuery.value || undefined } });
    rawDecks.value.push(...res.decks);
    nextPage.value += 1;
    totalPages.value = res.totalPages;
  } finally {
    loadingMore.value = false;
  }
}

watch([activeType, searchQuery], () => {
  loadFirstPage();
});

watch(sentinelRef, (el, oldEl) => {
  if (oldEl) observer?.unobserve(oldEl);
  if (el) observer?.observe(el);
});

onMounted(() => {
  observer = new IntersectionObserver((entries) => {
    if (entries[0]?.isIntersecting) loadMoreDecks();
  });
  loadFirstPage();
});

onUnmounted(() => {
  observer?.disconnect();
});

const { data: membershipsData, refresh: refreshMemberships } = await useFetch<{
  memberships: Record<number, number[]>;
}>("/api/decks/memberships");

const { data: manualDecksData, refresh: refreshManualDecks } = await useFetch<{
  decks: { id: number; name: string }[];
}>("/api/decks", { query: { type: "created" } });
const manualDecks = computed(() => manualDecksData.value?.decks ?? []);

function onDeckCreated(deck: { id: number; name: string }) {
  manualDecksData.value = { decks: [...manualDecks.value, deck] };
}

const togglingMembership = reactive<Record<string, boolean>>({});
const deckToggleError = ref<string | null>(null);

// Unticking the deck being viewed is the same as Remove, so the row goes too.
async function toggleDeckMembership(cardId: number, deckId: number, checked: boolean) {
  const key = `${cardId}-${deckId}`;
  deckToggleError.value = null;
  togglingMembership[key] = true;
  try {
    await $fetch("/api/decks/cards", {
      method: checked ? "POST" : "DELETE",
      body: { deckId, cardId },
    });
    if (!checked && activeType.value === "created" && deckId === selectedId.value) {
      deckCards.value = deckCards.value.filter((c) => c.id !== cardId);
    }
  } catch (err) {
    deckToggleError.value = extractErrorMessage(err, "Failed to update deck membership.");
  } finally {
    await refreshMemberships();
    togglingMembership[key] = false;
  }
}

function isCardInDeck(cardId: number): boolean {
  if (selectedId.value === null) return false;
  return (membershipsData.value?.memberships[cardId] ?? []).includes(selectedId.value);
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// A cover that fails to load (a deck picture whose file has gone missing, an
// AniList cover that can't be reached) or that offline mode won't fetch falls
// back to the monogram instead of an empty box.
const brokenCovers = ref(new Set<string>());
const { offlineMode } = useNetworkMode();

function markCoverBroken(url: string | null) {
  if (url) brokenCovers.value.add(url);
}

function usableCover(url: string | null): string | null {
  if (!url || brokenCovers.value.has(url)) return null;
  return networkImageSrc(url, offlineMode.value) ? url : null;
}

const deckItems = computed<DeckItem[]>(() => {
  if (activeType.value === "artist") {
    return (rawDecks.value as ArtistDeck[]).map((d) => ({
      id: d.id,
      label: d.name,
      sublabel: null,
      coverImageUrl: null,
      cardCount: d.cardCount,
      passRate: d.passRate,
      dueCount: d.dueCount,
      inMyDecks: d.inMyDecks,
      criterion: null,
    }));
  }
  if (activeType.value === "created") {
    return (rawDecks.value as ManualDeck[]).map((d) => ({
      id: d.id,
      label: d.name,
      sublabel: `Created ${formatDate(d.createdAt)}`,
      coverImageUrl: usableCover(d.imageUrl),
      cardCount: d.cardCount,
      passRate: d.passRate,
      dueCount: d.dueCount,
      inMyDecks: d.inMyDecks,
      criterion: d.gradingCriterion,
    }));
  }
  return (rawDecks.value as AnimeDeck[]).map((d) => ({
    id: d.id,
    label: d.titleEnglish,
    sublabel: d.titleRomaji,
    coverImageUrl: usableCover(d.coverImageUrl),
    cardCount: d.cardCount,
    passRate: d.passRate,
    dueCount: d.dueCount,
    inMyDecks: d.inMyDecks,
    criterion: null,
  }));
});

// The tile's pass rate is for this track, so a created deck not graded on the
// anime title says which one.
function tileCriterionLabel(item: DeckItem): string | null {
  return item.criterion && item.criterion !== "title" ? `Graded on ${describeCriterion(item.criterion).chip}` : null;
}

function formatPassRate(passRate: number | null): string | null {
  return passRate === null ? null : `${Math.round(passRate * 100)}%`;
}

// Artist/Created decks have no single cover image, unlike Anime decks
// (Anime.coverImageUrl). These give their tile a stable, hashed accent tint
// instead of the empty box that used to render there.
// Shared with CoverArt, so a card with no cover matches its deck's tile.
const deckTint = coverTint;
const deckInitial = coverInitial;

const selectedDeckCover = computed<string | null>(() => {
  if (selectedId.value === null) return null;
  return deckItems.value.find((item) => item.id === selectedId.value)?.coverImageUrl ?? null;
});

// The control reads the raw URL, not the cover: a picture that failed to load
// still counts as set, so it can be replaced or removed.
const selectedDeckImageUrl = computed<string | null>(() => {
  const match = (rawDecks.value as ManualDeck[]).find((d) => d.id === selectedId.value);
  return match?.imageUrl ?? null;
});

function onDeckPictureUpdated(imageUrl: string | null) {
  const match = (rawDecks.value as ManualDeck[]).find((d) => d.id === selectedId.value);
  if (match) match.imageUrl = imageUrl;
}

const cardSearchInput = ref("");
const cardSearchQuery = ref("");
let cardSearchDebounce: ReturnType<typeof setTimeout> | null = null;

function onCardSearchInput() {
  if (cardSearchDebounce) clearTimeout(cardSearchDebounce);
  cardSearchDebounce = setTimeout(() => {
    cardSearchQuery.value = cardSearchInput.value.trim();
  }, 250);
}

const deckLabel = ref("");
// Only a created deck stores one; null for artist and anime decks.
const deckCriterion = ref<GradingCriterion | null>(null);
// Null while the deck is not in My decks.
const myDeck = ref<{ newCardsPerDay: number } | null>(null);
const selectedDeck = computed(() => ({ type: activeType.value, id: selectedId.value! }));
const savingMyDeck = ref(false);
const myDeckError = ref<string | null>(null);
const savingCriterion = ref(false);
const criterionError = ref<string | null>(null);

const CRITERION_CATEGORY_OPTIONS: { category: GradingCategory; label: string }[] = [
  { category: "title", label: "Anime title" },
  { category: "song", label: "Song name" },
  { category: "slot", label: "OP/ED number" },
  { category: "artist", label: "Artist" },
];
const checkedCategories = computed(() => (deckCriterion.value ? criterionCategories(deckCriterion.value) : []));
const criterionHint = computed(() => {
  if (!deckCriterion.value) return "";
  if (deckCriterion.value === "title") return "Passes here move each card's anime-title schedule, shared with every other deck.";
  return `A pass needs ${describeCriterion(deckCriterion.value).spoken}, on a schedule of its own.`;
});

const newCardsHint = computed(() => {
  if (myDeck.value?.newCardsPerDay === 0) return "This deck adds no new cards to Study. Cards you have already started still come back.";
  if (deckCriterion.value && deckCriterion.value !== "title") return "New cards from this deck come up when you study this deck, since it grades more than the anime title.";
  return "Study brings in this many never-studied cards from this deck each day.";
});

async function setInMyDecks(add: boolean) {
  const deck = selectedDeck.value;
  savingMyDeck.value = true;
  myDeckError.value = null;
  try {
    await (add ? addToMyDecks(deck) : removeFromMyDecks(deck));
    await loadFirstDeckCardsPage({ quiet: true });
    await loadFirstPage();
  } catch (err) {
    myDeckError.value = extractErrorMessage(err, "Failed to update My decks.");
  } finally {
    savingMyDeck.value = false;
  }
}

// Why a box can't be flipped from where it is now. Anime title is locked
// rather than taking OP/ED down with it, since that would quietly move the
// deck onto a different track.
function categoryLockReason(category: GradingCategory): string | null {
  const checked = checkedCategories.value;
  const isChecked = checked.includes(category);
  if (isChecked && checked.length === 1) return "A deck grades at least one category.";
  if (category === "slot" && !isChecked && !checked.includes("title")) return "OP/ED number needs Anime title: the number means nothing without the show.";
  if (category === "title" && isChecked && checked.includes("slot")) return "Untick OP/ED number before Anime title.";
  return null;
}
const criterionLockNotes = computed(() => [
  ...new Set(CRITERION_CATEGORY_OPTIONS.map((o) => categoryLockReason(o.category)).filter((r): r is string => r !== null)),
]);

function toggleCriterionCategory(category: GradingCategory) {
  if (categoryLockReason(category)) return;
  const current = checkedCategories.value;
  const next = current.includes(category) ? current.filter((c) => c !== category) : [...current, category];
  const criterion = buildCriterion(next);
  if (criterion) void setDeckCriterion(criterion);
}

async function setDeckCriterion(criterion: GradingCriterion) {
  if (savingCriterion.value || selectedId.value === null || criterion === deckCriterion.value) return;
  const deckId = selectedId.value;
  savingCriterion.value = true;
  criterionError.value = null;
  try {
    const res = await $fetch<{ deck: ManualDeck }>("/api/decks", {
      method: "PATCH",
      body: { id: deckId, gradingCriterion: criterion },
    });
    if (selectedId.value === deckId) deckCriterion.value = res.deck.gradingCriterion;
    // Going back to the grid does not refetch it, and the tile names this
    // criterion and shows its pass rate.
    const tile = activeType.value === "created" ? (rawDecks.value as ManualDeck[]).find((d) => d.id === deckId) : undefined;
    if (tile) Object.assign(tile, { gradingCriterion: res.deck.gradingCriterion, passRate: res.deck.passRate });
  } catch (err) {
    if (selectedId.value === deckId) criterionError.value = extractErrorMessage(err, "Failed to change what this deck grades.");
  } finally {
    savingCriterion.value = false;
  }
}
const deckCards = ref<DeckCard[]>([]);
const cardsInitialPending = ref(true);
const cardsInitialError = ref(false);
const cardsNextPage = ref(1);
const cardsTotalPages = ref(1);
const cardsLoadingMore = ref(false);
const cardsSentinelRef = ref<HTMLElement | null>(null);
let cardsObserver: IntersectionObserver | null = null;

const deckCardRequests = createLatestRequest();
onScopeDispose(deckCardRequests.invalidate);

// `quiet` keeps the list on screen while it reloads: the pending state unmounts
// the whole detail body, which would close an open catalog modal mid-add.
async function loadFirstDeckCardsPage(options: { quiet?: boolean; throwOnError?: boolean } = {}) {
  const isCurrent = deckCardRequests.start();
  if (selectedId.value === null) return;
  if (!options.quiet) {
    cardsInitialPending.value = true;
    cardsInitialError.value = false;
  }
  try {
    const res = await $fetch<{
      deckLabel: string;
      gradingCriterion?: GradingCriterion;
      myDeck: { newCardsPerDay: number } | null;
      cards: DeckCard[];
      page: number;
      totalPages: number;
    }>(
      "/api/decks/cards",
      {
        query: {
          type: activeType.value,
          id: selectedId.value,
          page: 1,
          q: cardSearchQuery.value || undefined,
        },
      },
    );
    if (!isCurrent()) return;
    deckLabel.value = res.deckLabel;
    deckCriterion.value = res.gradingCriterion ?? null;
    myDeck.value = res.myDeck;
    myDeckError.value = null;
    criterionError.value = null;
    deckCards.value = res.cards;
    cardsNextPage.value = 2;
    cardsTotalPages.value = res.totalPages;
  } catch (error) {
    if (isCurrent() && options.throwOnError) throw error;
    if (isCurrent() && !options.quiet) cardsInitialError.value = true;
  } finally {
    if (isCurrent()) cardsInitialPending.value = false;
  }
}

async function loadMoreDeckCards() {
  if (cardsLoadingMore.value || cardsNextPage.value > cardsTotalPages.value || selectedId.value === null) return;
  cardsLoadingMore.value = true;
  try {
    const res = await $fetch<{ deckLabel: string; cards: DeckCard[]; page: number; totalPages: number }>(
      "/api/decks/cards",
      {
        query: {
          type: activeType.value,
          id: selectedId.value,
          page: cardsNextPage.value,
          q: cardSearchQuery.value || undefined,
        },
      },
    );
    // A card spliced in by previewCatalogCard may arrive again on a later page.
    const loaded = new Set(deckCards.value.map((c) => c.id));
    deckCards.value.push(...res.cards.filter((c) => !loaded.has(c.id)));
    cardsNextPage.value += 1;
    cardsTotalPages.value = res.totalPages;
  } finally {
    cardsLoadingMore.value = false;
  }
}

function replaceDeckCard(updated: DeckCard) {
  const idx = deckCards.value.findIndex((c) => c.id === updated.id);
  if (idx !== -1) deckCards.value[idx] = updated;
}

const {
  containerRef: deckBodyRef,
  width: inspectorWidth,
  dragging: inspectorDragging,
  onPointerDown: onResizerPointerDown,
  reset: resetInspectorWidth,
} = useResizablePane();

// Held as an id, like /cards, so an in-place list update re-resolves to the
// fresh row, and a row that leaves the list empties the rail.
const selectedCardId = ref<number | null>(null);
const selectedCard = computed(() => deckCards.value.find((c) => c.id === selectedCardId.value) ?? null);

watch(selectedId, () => {
  selectedCardId.value = null;
});

// Only an artist deck lists an artist's other songs; anime and manual decks
// are not about one artist, and an unusable name has nothing to search for.
const catalogQuery = computed(() => (activeType.value === "artist" ? artistCatalogQuery(deckLabel.value) : null));

// A song just added for this artist joins the derived deck but may sit beyond
// the loaded page, so it is spliced to the front when missing, as /cards does
// for a card handed over from elsewhere. The emitted row is the full server row.
function previewCatalogCard(card: { id: number }) {
  if (!deckCards.value.some((c) => c.id === card.id)) deckCards.value.unshift(card as DeckCard);
  selectedCardId.value = card.id;
}

function selectCard(id: number) {
  selectedCardId.value = selectedCardId.value === id ? null : id;
}

// /api/decks/cards carries the Card row's schedule, which is the anime-title
// track, so a deck graded on anything else would show the wrong box and due date.
const showSchedule = computed(() => activeType.value !== "created" || deckCriterion.value === "title");

const currentDeck = computed(() => (selectedId.value === null ? null : { type: activeType.value, id: selectedId.value }));

watch([selectedId, cardSearchQuery], ([id]) => {
  if (id !== null) {
    loadFirstDeckCardsPage();
  }
});

watch(cardsSentinelRef, (el, oldEl) => {
  if (oldEl) cardsObserver?.unobserve(oldEl);
  if (el) cardsObserver?.observe(el);
});

onMounted(() => {
  cardsObserver = new IntersectionObserver((entries) => {
    if (entries[0]?.isIntersecting) loadMoreDeckCards();
  });
  if (selectedId.value !== null) loadFirstDeckCardsPage();
});

onUnmounted(() => {
  cardsObserver?.disconnect();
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

const newDeckName = ref("");
const isCreatingDeck = ref(false);
const createDeckError = ref<string | null>(null);
const showNewDeckForm = ref(false);

async function createDeck() {
  const name = newDeckName.value.trim();
  if (!name) return;

  createDeckError.value = null;
  isCreatingDeck.value = true;
  try {
    await $fetch("/api/decks", { method: "POST", body: { name } });
    newDeckName.value = "";
    showNewDeckForm.value = false;
    await Promise.all([loadFirstPage(), refreshManualDecks()]);
  } catch (err) {
    createDeckError.value = extractErrorMessage(err, "Failed to create deck.");
  } finally {
    isCreatingDeck.value = false;
  }
}

const createWithImportOpen = ref(false);
const createWithFiltersOpen = ref(false);
const createdViaImport = ref(false);

// The new tile only appears on a grid reload, which waits until the modal closes
// so the grid does not shift behind it.
async function closeCreateWithImport() {
  createWithImportOpen.value = false;
  createWithFiltersOpen.value = false;
  if (!createdViaImport.value) return;
  createdViaImport.value = false;
  cancelNewDeck();
  await Promise.all([loadFirstPage(), refreshManualDecks()]);
}

function cancelNewDeck() {
  showNewDeckForm.value = false;
  newDeckName.value = "";
  createDeckError.value = null;
}

const editingDeckId = ref<number | null>(null);
const editDeckName = ref("");
const isRenamingDeck = ref(false);
const renameDeckError = ref<string | null>(null);

function startRenameDeck(item: DeckItem) {
  editingDeckId.value = item.id;
  editDeckName.value = item.label;
  renameDeckError.value = null;
}

function cancelRenameDeck() {
  editingDeckId.value = null;
  renameDeckError.value = null;
}

async function saveRenameDeck(id: number) {
  const name = editDeckName.value.trim();
  if (!name) return;

  renameDeckError.value = null;
  isRenamingDeck.value = true;
  try {
    await $fetch("/api/decks", { method: "PATCH", body: { id, name } });
    editingDeckId.value = null;
    await Promise.all([loadFirstPage(), refreshManualDecks()]);
  } catch (err) {
    renameDeckError.value = extractErrorMessage(err, "Failed to rename deck.");
  } finally {
    isRenamingDeck.value = false;
  }
}

const deletingDeckId = ref<number | null>(null);
const deleteDeckError = ref<string | null>(null);

async function deleteDeck(id: number) {
  deleteDeckError.value = null;
  deletingDeckId.value = id;
  try {
    await $fetch("/api/decks", { method: "DELETE", body: { id } });
    await Promise.all([loadFirstPage(), refreshManualDecks()]);
  } catch (err) {
    deleteDeckError.value = extractErrorMessage(err, "Failed to delete deck.");
  } finally {
    deletingDeckId.value = null;
  }
}

const exportPath = ref("");
const includeAudio = ref(false);
const isExporting = ref(false);
const exportSummary = ref<string | null>(null);
const exportError = ref<string | null>(null);

async function exportDeck() {
  if (selectedId === null || !exportPath.value.trim()) return;

  exportSummary.value = null;
  exportError.value = null;
  isExporting.value = true;
  try {
    const result = await $fetch<{ exportedTo: string; cardCount: number; audioFileCount: number }>(
      "/api/decks/export",
      {
        method: "POST",
        body: {
          scope: { type: activeType.value, id: selectedId.value },
          destPath: exportPath.value.trim(),
          includeAudio: includeAudio.value,
        },
      },
    );
    exportSummary.value = `Exported ${result.cardCount} card${result.cardCount === 1 ? "" : "s"} (${result.audioFileCount} audio file${result.audioFileCount === 1 ? "" : "s"}) to ${result.exportedTo}`;
  } catch (err) {
    exportError.value = extractErrorMessage(err, "Failed to export deck.");
  } finally {
    isExporting.value = false;
  }
}

const removingCardId = ref<number | null>(null);
const removeCardError = ref<string | null>(null);

async function removeCardFromManualDeck(cardId: number) {
  if (selectedId.value === null) return;

  removeCardError.value = null;
  removingCardId.value = cardId;
  try {
    await $fetch("/api/decks/cards", { method: "DELETE", body: { deckId: selectedId.value, cardId } });
    deckCards.value = deckCards.value.filter((c) => c.id !== cardId);
  } catch (err) {
    removeCardError.value = extractErrorMessage(err, "Failed to remove card from deck.");
  } finally {
    removingCardId.value = null;
  }
}

// The inspector has already deleted the card from the library. The grid's
// count for this deck is decremented in place, since going back to the grid
// does not refetch it.
async function onCardDeleted(cardId: number) {
  deckCards.value = deckCards.value.filter((c) => c.id !== cardId);
  const deck = (rawDecks.value as { id: number; cardCount: number }[]).find((d) => d.id === selectedId.value);
  if (deck) deck.cardCount = Math.max(0, deck.cardCount - 1);
  await refreshMemberships();
}

const addCardQuery = ref("");
const addCardResults = ref<DeckCard[]>([]);
const addAnimeResults = ref<AniListResult[] | null>(null);
const addCardPending = ref(false);
const addCardError = ref<string | null>(null);
const addAnimeOffline = ref(false);
const addingCardId = ref<number | null>(null);
const addAnimeModalTarget = ref<AniListResult | null>(null);

let addCardDebounce: ReturnType<typeof setTimeout> | null = null;
let addCardSearchGeneration = 0;

async function runAddCardSearch() {
  const q = addCardQuery.value.trim();
  const generation = ++addCardSearchGeneration;
  addCardError.value = null;
  addAnimeOffline.value = false;

  if (q.length < 2) {
    addCardResults.value = [];
    addAnimeResults.value = null;
    addCardPending.value = false;
    return;
  }

  addCardPending.value = true;
  addCardError.value = null;
  addAnimeResults.value = null;
  try {
    const res = await $fetch<{ cards: DeckCard[] }>("/api/search", { query: { q } });
    if (generation !== addCardSearchGeneration) return;
    addCardResults.value = res.cards;
  } catch (err) {
    if (generation !== addCardSearchGeneration) return;
    addCardError.value = extractErrorMessage(err, "Search failed.");
    addCardPending.value = false;
    return;
  }

  if (addCardResults.value.length === 0 && offlineMode.value === true) {
    addAnimeOffline.value = true;
  } else if (addCardResults.value.length === 0) {
    try {
      const res = await $fetch<{ results: AniListResult[] }>("/api/lookup/anilist-search", { query: { q } });
      if (generation === addCardSearchGeneration) addAnimeResults.value = res.results;
    } catch (err) {
      if (generation === addCardSearchGeneration) {
        if (isOfflineModeError(err)) addAnimeOffline.value = true;
        else addCardError.value = extractErrorMessage(err, "Anime search failed. Please try again.");
      }
    }
  }
  if (generation === addCardSearchGeneration) addCardPending.value = false;
}

function onAddCardInput() {
  addCardSearchGeneration += 1;
  addCardPending.value = false;
  addCardResults.value = [];
  addAnimeResults.value = null;
  addAnimeOffline.value = false;
  if (addCardDebounce) clearTimeout(addCardDebounce);
  addCardDebounce = setTimeout(runAddCardSearch, 250);
}

function resetAddCardSearch() {
  if (addCardDebounce) clearTimeout(addCardDebounce);
  addCardSearchGeneration += 1;
  addCardPending.value = false;
  addCardQuery.value = "";
  addCardResults.value = [];
  addAnimeResults.value = null;
  addCardError.value = null;
}

function addCardRowClick(cardId: number) {
  if (isCardInDeck(cardId) || addingCardId.value === cardId) return;
  addCardToCurrentDeck(cardId);
}

async function addCardToCurrentDeck(cardId: number) {
  if (selectedId.value === null) return;

  addCardError.value = null;
  addingCardId.value = cardId;
  try {
    await $fetch("/api/decks/cards", { method: "POST", body: { deckId: selectedId.value, cardId } });
    await Promise.all([loadFirstDeckCardsPage(), refreshMemberships()]);
  } catch (err) {
    addCardError.value = extractErrorMessage(err, "Failed to add card to deck.");
  } finally {
    addingCardId.value = null;
  }
}

function openAddAnimeModal(result: AniListResult) {
  addAnimeModalTarget.value = result;
}

const copyCardsModalOpen = ref(false);
const filterCardsModalOpen = ref(false);

// Imported cards can land anywhere in createdAt order, so reload the list fresh.
// The grid's tile count is bumped in place, since going back to the grid does not refetch it.
async function onCardsCopied(result: Pick<CopyCardsResult, "added">) {
  const deck = (rawDecks.value as { id: number; cardCount: number }[]).find((d) => d.id === selectedId.value);
  if (deck) deck.cardCount += result.added;
  await Promise.all([loadFirstDeckCardsPage(), refreshMemberships()]);
}

async function closeAddAnimeModal() {
  addAnimeModalTarget.value = null;
  resetAddCardSearch();
  await Promise.all([loadFirstDeckCardsPage(), refreshMemberships()]);
}

function setType(type: DeckType) {
  editingDeckId.value = null;
  createDeckError.value = null;
  showNewDeckForm.value = false;
  newDeckName.value = "";
  searchInput.value = "";
  searchQuery.value = "";
  router.push({ query: { type } });
}

function resetCardSearch() {
  cardSearchInput.value = "";
  cardSearchQuery.value = "";
}

function selectDeck(id: number) {
  exportSummary.value = null;
  exportError.value = null;
  resetAddCardSearch();
  resetCardSearch();
  router.push({ query: { type: activeType.value, id } });
}

function backToDecks() {
  resetAddCardSearch();
  resetCardSearch();
  router.push({ query: { type: activeType.value } });
}
</script>

<template>
  <main class="decks">
    <template v-if="selectedId === null">
      <header class="decks-header decks-header-grid">
        <h1>Decks</h1>
        <div class="header-center">
          <input
            v-model="searchInput"
            type="text"
            :placeholder="searchPlaceholder"
            class="search-input"
            @input="onSearchInput"
          />
          <div class="header-controls">
            <div class="tab-seg" role="tablist">
              <button
                type="button"
                class="tab-seg-btn"
                :class="{ active: activeType === 'anime' }"
                @click="setType('anime')"
              >
                By title
              </button>
              <button
                type="button"
                class="tab-seg-btn"
                :class="{ active: activeType === 'artist' }"
                @click="setType('artist')"
              >
                By artist
              </button>
              <button
                type="button"
                class="tab-seg-btn"
                :class="{ active: activeType === 'created' }"
                @click="setType('created')"
              >
                Created
              </button>
            </div>
            <NuxtLink to="/study" class="study-all-btn">My decks</NuxtLink>
            <NuxtLink to="/listen?type=all" class="study-theme-btn">Listen all</NuxtLink>
          </div>
        </div>
        <span class="header-spacer" aria-hidden="true" />
      </header>

      <div class="decks-body">
      <div v-if="initialPending" class="state">
        <MascotState pose="laptop">
          <ActivityStatus :request-key="`${activeType}:${searchQuery}`" label="Loading your decks" />
        </MascotState>
      </div>
      <div v-else-if="initialError" class="state state-error">
        <MascotState pose="slump">Couldn't load decks. Try refreshing.</MascotState>
      </div>
      <template v-else>
        <div v-if="deckItems.length || (activeType === 'created' && !searchQuery)" class="deck-grid">
          <div
            v-for="item in deckItems"
            :key="item.id"
            class="deck-tile"
            :class="{ 'deck-tile-clickable': editingDeckId !== item.id }"
            @click="editingDeckId === item.id ? undefined : selectDeck(item.id)"
          >
            <div class="deck-tile-cover">
              <NetworkImage v-if="item.coverImageUrl" :src="item.coverImageUrl" alt="" @error="markCoverBroken(item.coverImageUrl)" />
              <div
                v-else
                class="deck-tile-monogram"
                :style="{ '--tint': `var(${deckTint(item.id)})` }"
              >
                <span class="deck-tile-monogram-letter">{{ deckInitial(item.label) }}</span>
                <span v-if="activeType === 'created'" class="deck-tile-monogram-badge" aria-hidden="true">✦</span>
              </div>
              <span v-if="item.inMyDecks" class="deck-tile-due">{{ item.dueCount ? `${item.dueCount} due` : "In My decks" }}</span>
            </div>
            <template v-if="activeType === 'created' && editingDeckId === item.id">
              <div class="deck-rename-form" @click.stop>
                <input v-model="editDeckName" type="text" :disabled="isRenamingDeck" class="path-input" />
                <div class="deck-tile-new-actions">
                  <button
                    type="button"
                    class="export-btn"
                    :disabled="isRenamingDeck || !editDeckName.trim()"
                    @click="saveRenameDeck(item.id)"
                  >
                    Save
                  </button>
                  <button type="button" class="rename-btn" :disabled="isRenamingDeck" @click="cancelRenameDeck">
                    Cancel
                  </button>
                </div>
              </div>
            </template>
            <template v-else>
              <div class="deck-tile-meta" :title="item.sublabel ?? undefined">
                <span class="deck-tile-label">{{ item.label }}</span>
                <span class="deck-tile-count">
                  {{ item.cardCount }} card{{ item.cardCount === 1 ? "" : "s" }}
                  <template v-if="formatPassRate(item.passRate)"> &middot; {{ formatPassRate(item.passRate) }}</template>
                </span>
                <span v-if="tileCriterionLabel(item)" class="deck-tile-criterion" :title="tileCriterionLabel(item) ?? undefined">
                  {{ tileCriterionLabel(item) }}
                </span>
              </div>
              <div v-if="activeType === 'created'" class="deck-tile-actions" @click.stop>
                <button type="button" class="rename-btn" @click="startRenameDeck(item)">Rename</button>
                <button
                  type="button"
                  class="remove-btn"
                  :disabled="deletingDeckId === item.id"
                  @click="deleteDeck(item.id)"
                >
                  {{ deletingDeckId === item.id ? "Deleting..." : "Delete" }}
                </button>
              </div>
            </template>
          </div>

          <div v-if="activeType === 'created'" class="deck-tile deck-tile-new-wrap">
            <template v-if="showNewDeckForm">
              <div class="deck-tile-cover deck-tile-cover-empty" />
              <div class="deck-tile-new-form" @click.stop>
                <input
                  v-model="newDeckName"
                  type="text"
                  placeholder="Deck name"
                  :disabled="isCreatingDeck"
                  class="path-input"
                  @keyup.enter="createDeck"
                />
                <div class="deck-tile-new-actions">
                  <button
                    type="button"
                    class="export-btn"
                    :disabled="isCreatingDeck || !newDeckName.trim()"
                    @click="createDeck"
                  >
                    {{ isCreatingDeck ? "Creating..." : "Create" }}
                  </button>
                  <button
                    type="button"
                    class="rename-btn"
                    :disabled="isCreatingDeck"
                    @click="createWithImportOpen = true"
                  >
                    Import cards...
                  </button>
                  <button
                    type="button"
                    class="rename-btn"
                    :disabled="isCreatingDeck"
                    @click="createWithFiltersOpen = true"
                  >
                    From filters...
                  </button>
                  <button type="button" class="rename-btn" :disabled="isCreatingDeck" @click="cancelNewDeck">
                    Cancel
                  </button>
                </div>
                <p v-if="createDeckError" class="export-error create-deck-error">{{ createDeckError }}</p>
              </div>
            </template>
            <button v-else type="button" class="deck-tile-new" @click="showNewDeckForm = true">+ New deck</button>
          </div>
        </div>
        <div v-else-if="searchQuery" class="state">
          <MascotState pose="surprised">No decks match "{{ searchQuery }}".</MascotState>
        </div>
        <p v-else class="state state-empty">
          <MascotKai pose="point" />
          <span>No decks yet. <NuxtLink to="/cards">Add a card</NuxtLink> to start one.</span>
        </p>
        <p v-if="renameDeckError" class="export-error create-deck-error">{{ renameDeckError }}</p>
        <p v-if="deleteDeckError" class="export-error create-deck-error">{{ deleteDeckError }}</p>
        <div v-if="deckItems.length" ref="sentinelRef" class="scroll-sentinel">
          <span v-if="loadingMore" class="loading-more">
            <ActivityStatus label="Loading more decks" />
          </span>
        </div>
      </template>
      </div>
    </template>

    <template v-else>
      <header class="decks-header decks-header-detail">
        <div class="header-title">
          <button type="button" class="back-btn" @click="backToDecks">&larr; Back to decks</button>
        </div>
        <div class="header-center">
          <input
            v-model="cardSearchInput"
            type="text"
            placeholder="Search this deck's cards..."
            class="search-input"
            @input="onCardSearchInput"
          />
          <div class="header-controls">
            <NuxtLink v-if="deckLabel && myDeck" :to="`/study?type=${activeType}&id=${selectedId}`" class="study-all-btn">Study this deck</NuxtLink>
            <button
              v-else
              type="button"
              class="study-all-btn"
              :class="{ 'is-pending': !deckLabel }"
              :disabled="savingMyDeck || !deckLabel"
              @click="setInMyDecks(true)"
            >
              Add to My decks
            </button>
            <NuxtLink :to="`/listen?type=${activeType}&id=${selectedId}`" class="study-theme-btn">Listen</NuxtLink>
            <template v-if="deckLabel && myDeck">
              <NuxtLink :to="`/study?type=${activeType}&id=${selectedId}&themes=OP`" class="study-theme-btn">Openings only</NuxtLink>
              <NuxtLink :to="`/study?type=${activeType}&id=${selectedId}&themes=ED`" class="study-theme-btn">Endings only</NuxtLink>
            </template>
          </div>
        </div>
        <span class="header-spacer" aria-hidden="true" />
      </header>

      <div
        ref="deckBodyRef"
        class="deck-detail-body"
        :class="{ resizing: inspectorDragging, 'has-selection': selectedCard !== null }"
        :style="{ '--inspector-width': `${inspectorWidth}px` }"
      >
        <div class="list-pane">
          <div v-if="cardsInitialPending" class="state">
            <MascotState pose="laptop">
              <ActivityStatus :request-key="`${selectedId}:${cardSearchQuery}`" label="Loading deck cards" />
            </MascotState>
          </div>
          <div v-else-if="cardsInitialError" class="state state-error">
            <MascotState pose="slump">Couldn't load this deck. Try refreshing.</MascotState>
          </div>
          <template v-else>
            <div class="deck-detail-title">
              <NetworkImage
                v-if="selectedDeckCover"
                :src="selectedDeckCover"
                alt=""
                class="cover-thumb cover-thumb-lg"
                @error="markCoverBroken(selectedDeckCover)"
              />
              <h2>{{ deckLabel }}</h2>
            </div>

            <DeckPictureControl
              v-if="activeType === 'created' && selectedId !== null"
              :deck-id="selectedId"
              :image-url="selectedDeckImageUrl"
              @updated="onDeckPictureUpdated"
            />

            <div v-if="activeType === 'created' && deckCriterion" class="criterion-block">
              <span class="criterion-label">Graded on</span>
              <div class="criterion-options" role="group" aria-label="Graded on">
                <label
                  v-for="option in CRITERION_CATEGORY_OPTIONS"
                  :key="option.category"
                  class="criterion-option"
                  :class="{ locked: categoryLockReason(option.category) }"
                >
                  <input
                    type="checkbox"
                    :checked="checkedCategories.includes(option.category)"
                    :disabled="savingCriterion || categoryLockReason(option.category) !== null"
                    @click.prevent="toggleCriterionCategory(option.category)"
                  />
                  {{ option.label }}
                </label>
              </div>
              <p class="criterion-hint">{{ criterionHint }}</p>
              <p v-for="note in criterionLockNotes" :key="note" class="criterion-hint criterion-lock-note">{{ note }}</p>
              <p v-if="criterionError" class="export-error criterion-error">{{ criterionError }}</p>
            </div>

            <p v-if="myDeckError" class="export-error" role="alert">{{ myDeckError }}</p>
            <div v-if="myDeck" class="criterion-block">
              <span class="criterion-label">My decks</span>
              <DeckNewCardsControl
                :deck="selectedDeck"
                :deck-name="deckLabel"
                :per-day="myDeck.newCardsPerDay"
                @saved="myDeck = { newCardsPerDay: $event }"
              />
              <button type="button" class="rename-btn" :disabled="savingMyDeck" @click="setInMyDecks(false)">Remove from My decks</button>
              <p class="criterion-hint">{{ newCardsHint }}</p>
            </div>

            <div v-if="activeType === 'created'" class="add-card-block">
              <div class="add-card-head">
                <h3>Add cards</h3>
                <div class="add-card-head-actions">
                  <button type="button" class="rename-btn" @click="copyCardsModalOpen = true">Import from deck</button>
                  <button type="button" class="rename-btn" @click="filterCardsModalOpen = true">From filters</button>
                </div>
              </div>
              <input
                v-model="addCardQuery"
                type="text"
                placeholder="Search cards, or a new anime title..."
                class="path-input"
                @input="onAddCardInput"
              />
              <p v-if="addCardPending" class="state">
                <ActivityStatus :request-key="addCardQuery" label="Searching cards and anime" />
              </p>
              <p v-else-if="addCardError" class="export-error">{{ addCardError }}</p>
              <ul v-else-if="addCardResults.length" class="add-card-results">
                <li
                  v-for="r in addCardResults"
                  :key="r.id"
                  class="add-card-result-row"
                  :class="{ 'row-clickable': !isCardInDeck(r.id) }"
                  @click="addCardRowClick(r.id)"
                >
                  <span class="add-card-result-text">
                    {{ r.songTitle }}
                    <span class="deck-sublabel">{{ r.artistName }} - {{ r.animeTitleEnglish }}</span>
                  </span>
                  <button
                    v-if="!isCardInDeck(r.id)"
                    type="button"
                    class="export-btn add-card-btn"
                    :disabled="addingCardId === r.id"
                    @click.stop="addCardToCurrentDeck(r.id)"
                  >
                    {{ addingCardId === r.id ? "Adding..." : "Add" }}
                  </button>
                  <span v-else class="added-badge">Added</span>
                </li>
              </ul>
              <OfflineNotice v-else-if="addAnimeOffline" message="Adding a new anime needs online mode." />
              <template v-else-if="addAnimeResults">
                <p class="add-card-group-label">Add a new anime</p>
                <ul v-if="addAnimeResults.length" class="add-card-results">
                  <li
                    v-for="r in addAnimeResults"
                    :key="r.aniListId"
                    class="add-card-result-row row-clickable"
                    @click="openAddAnimeModal(r)"
                  >
                    <span class="add-card-result-text">
                      {{ r.titleRomaji }}
                      <span v-if="r.titleEnglish" class="deck-sublabel">{{ r.titleEnglish }}</span>
                    </span>
                    <button type="button" class="export-btn add-card-btn" @click.stop="openAddAnimeModal(r)">
                      Select
                    </button>
                  </li>
                </ul>
                <p v-else class="state">No matching cards or anime found for "{{ addCardQuery.trim() }}".</p>
              </template>
            </div>

            <div v-if="catalogQuery" class="catalog-block">
              <h3>Other songs by {{ deckLabel }}</h3>
              <CardAddArtistResults
                :query="catalogQuery"
                :has-default-download-folder="hasDefaultDownloadFolder"
                @refresh="loadFirstDeckCardsPage({ quiet: true })"
                @preview="previewCatalogCard"
              />
            </div>

            <CardTable
              v-if="deckCards.length"
              :cards="deckCards"
              :selected-id="selectedCardId"
              @select="selectCard"
            />
            <div v-else-if="cardSearchQuery" class="state">
              <MascotState pose="surprised">No cards match "{{ cardSearchQuery }}".</MascotState>
            </div>
            <div v-else class="state">
              <MascotState pose="shy">No cards in this deck.</MascotState>
            </div>
            <p v-if="removeCardError" class="export-error">{{ removeCardError }}</p>
            <div v-if="deckCards.length" ref="cardsSentinelRef" class="scroll-sentinel">
              <span v-if="cardsLoadingMore" class="loading-more">
                <ActivityStatus label="Loading more deck cards" />
              </span>
            </div>

            <div v-if="activeType !== 'created'" class="export-block">
              <h3>Export deck</h3>
              <div class="export-form">
                <input
                  v-model="exportPath"
                  type="text"
                  placeholder="/path/to/empty/or/new/folder"
                  :disabled="isExporting"
                  class="path-input"
                />
                <label class="checkbox-label">
                  <input v-model="includeAudio" type="checkbox" :disabled="isExporting" />
                  Include audio
                </label>
                <button type="button" class="export-btn" :disabled="isExporting || !exportPath.trim()" @click="exportDeck">
                  {{ isExporting ? "Exporting..." : "Export" }}
                </button>
              </div>
              <p v-if="exportSummary" class="export-summary">{{ exportSummary }}</p>
              <p v-if="exportError" class="export-error">{{ exportError }}</p>
            </div>
          </template>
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
          <button v-if="selectedCard" type="button" class="inspector-back" @click="selectedCardId = null">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            {{ deckLabel || "Deck" }}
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
            :current-deck="currentDeck"
            :show-schedule="showSchedule"
            :delete-confirm-text="
              activeType === 'created'
                ? 'Delete this card from your library, not just this deck? This also removes its downloaded files.'
                : undefined
            "
            @updated="replaceDeckCard"
            :reload-metadata="() => loadFirstDeckCardsPage({ quiet: true, throwOnError: true })"
            @deleted="onCardDeleted"
            @toggle-deck="toggleDeckMembership"
            @deck-created="onDeckCreated"
          >
            <template v-if="activeType === 'created'" #actions="{ card }">
              <button
                type="button"
                class="remove-btn"
                :disabled="removingCardId === card.id"
                @click="removeCardFromManualDeck(card.id)"
              >
                {{ removingCardId === card.id ? "Removing..." : "Remove from deck" }}
              </button>
            </template>
          </CardInspector>
        </aside>
      </div>
    </template>

    <DeckAddAnimeModal
      :open="addAnimeModalTarget !== null"
      :target="addAnimeModalTarget"
      :deck-id="selectedId"
      @close="closeAddAnimeModal"
    />

    <DeckCopyCardsModal
      :open="copyCardsModalOpen"
      :deck-id="selectedId"
      :deck-name="deckLabel"
      @close="copyCardsModalOpen = false"
      @copied="onCardsCopied"
    />

    <DeckFilterCardsModal
      :open="filterCardsModalOpen"
      :deck-id="selectedId"
      :deck-name="deckLabel"
      @close="filterCardsModalOpen = false"
      @copied="onCardsCopied"
    />

    <DeckCopyCardsModal
      :open="createWithImportOpen"
      :deck-id="null"
      :deck-name="newDeckName.trim()"
      create
      @close="closeCreateWithImport"
      @created="createdViaImport = true"
    />

    <DeckFilterCardsModal
      :open="createWithFiltersOpen"
      :deck-id="null"
      :deck-name="newDeckName.trim()"
      create
      @close="closeCreateWithImport"
      @created="createdViaImport = true"
    />
  </main>
</template>

<style scoped>
/* Fills the content column, like /study and /cards after 50b/50c. */
.decks {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.decks-header {
  flex: none;
  display: grid;
  /* The empty right column mirrors the title column, so the centre group sits
     in the middle of the page rather than the middle of the leftover space. */
  grid-template-columns: 1fr minmax(0, auto) 1fr;
  align-items: center;
  gap: 20px;
  min-height: var(--header-height);
  padding: 16px 28px;
  background: var(--surface-sunken);
  border-bottom: 1px solid var(--border);
}

.decks-header h1 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 400;
  line-height: 1;
}

.header-center {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

/* Keeps its width while the deck label loads, so the centred group does not
   shift sideways when the button appears. Hidden elements take no clicks or focus. */
/* Keeps its width while the deck label loads, so the centred group does not
   shift sideways when the button appears. Hidden elements take no clicks or focus. */
.study-all-btn.is-pending {
  visibility: hidden;
}

.header-controls {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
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

/* Border and glow, never a fill - same reasoning as the old .toggle-btn.active
   had: main.css's ambient-glass block replaces backgrounds with !important,
   so a solid fill would be stripped under ambient mode. */
.tab-seg-btn.active {
  background: color-mix(in srgb, var(--accent) 14%, var(--surface));
  color: var(--accent);
}

.decks-header .search-input {
  flex: 1 1 320px;
  min-width: 0;
  max-width: 520px;
  width: 520px;
  margin: 0;
}

.study-all-btn {
  flex: none;
  display: inline-block;
  border: none;
  cursor: pointer;
  padding: 8px 18px;
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-ink);
  font-family: var(--font-sans);
  font-weight: 700;
  text-decoration: none;
  white-space: nowrap;
}

.study-theme-btn {
  flex: none;
  display: inline-block;
  padding: 7px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent);
  color: var(--accent);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
  white-space: nowrap;
}

.decks-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 20px 28px 28px;
}

/* A deck's detail is /cards' split pane: the list scrolls on the left, the
   inspector rail on the right. The inspector's own left border separates
   them, so there is no gap. */
.deck-detail-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 0 var(--inspector-width, 400px);
  align-items: stretch;
}

.deck-detail-body.resizing {
  cursor: col-resize;
  user-select: none;
}

.list-pane {
  min-width: 0;
  overflow-y: auto;
  padding: 20px 28px 28px;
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
  background: var(--accent);
}

.inspector {
  min-width: 0;
  overflow-y: auto;
  background: var(--surface-sunken);
  border-left: 1px solid var(--border);
}

h2 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 400;
  line-height: 1;
}

.deck-detail-title {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
}

.criterion-block {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin: -8px 0 20px;
}

.criterion-label {
  color: var(--muted);
  font-weight: 700;
  font-size: 13px;
}

.criterion-options {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
}

.criterion-option {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  cursor: pointer;
}

.criterion-option:has(input:disabled) {
  cursor: not-allowed;
}

.criterion-option.locked {
  color: var(--muted);
}

.criterion-block .criterion-lock-note {
  color: var(--faint);
}

.criterion-hint {
  flex-basis: 100%;
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.criterion-block .criterion-error {
  flex-basis: 100%;
  margin: 0;
}

.back-btn {
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--muted);
  font-family: var(--font-sans);
  font-weight: 700;
  cursor: pointer;
}

.search-input {
  display: block;
  width: 100%;
  margin: 0 0 16px;
  padding: 12px 16px;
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

.scroll-sentinel {
  display: flex;
  justify-content: center;
  padding: 20px 0 4px;
  min-height: 1px;
}

.loading-more {
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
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

/* auto-fill + a bounded min width, not a fixed column count - fixed columns
   stretch each 2:3 cover to fill the row on a wide window, making rows tall
   enough that only about one fits before the body has to scroll. */
.deck-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 20px;
}

.deck-tile {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.deck-tile-clickable {
  cursor: pointer;
}

.deck-tile-clickable:hover .deck-tile-cover {
  border-color: var(--accent);
  box-shadow: var(--shadow-soft);
  transform: translateY(-3px);
}

.deck-tile-clickable:hover .deck-tile-label {
  color: var(--accent);
}

.deck-tile-cover {
  position: relative;
  aspect-ratio: 2 / 3;
  border-radius: var(--radius);
  background: var(--surface-raised);
  border: 1.5px solid var(--border);
  overflow: hidden;
  transition:
    transform 0.18s ease,
    box-shadow 0.18s ease,
    border-color 0.18s ease;
}

@media (prefers-reduced-motion: reduce) {
  .deck-tile-cover {
    transition: none;
  }

  .deck-tile-clickable:hover .deck-tile-cover {
    transform: none;
  }
}

.deck-tile-cover img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.deck-tile-monogram {
  width: 100%;
  height: 100%;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  /* a soft diagonal wash plus a faint dot pattern, so a deck without a
     cover still reads as a poster rather than a flat swatch */
  background:
    radial-gradient(color-mix(in srgb, var(--tint) 22%, transparent) 1.2px, transparent 1.6px) 0 0 / 14px 14px,
    linear-gradient(160deg, color-mix(in srgb, var(--tint) 28%, var(--surface-raised)), color-mix(in srgb, var(--tint) 10%, var(--surface-raised)));
}

.deck-tile-monogram-letter {
  font-family: var(--font-display);
  font-size: 46px;
  font-weight: 400;
  line-height: 1;
  color: var(--tint);
  text-shadow: 0 3px 0 color-mix(in srgb, var(--tint) 22%, transparent);
}

.deck-tile-monogram-badge {
  position: absolute;
  bottom: 8px;
  right: 8px;
  font-size: 14px;
  color: var(--tint);
}

.deck-tile-due {
  position: absolute;
  top: 8px;
  right: 8px;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  border: 2px solid var(--surface);
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 11px;
  font-weight: 900;
  box-shadow: 0 2px 6px color-mix(in srgb, var(--accent) 35%, transparent);
}

.deck-tile-meta {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.deck-tile-label {
  font-size: 14px;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.deck-tile-count {
  font-size: 12px;
  color: var(--faint);
}

.deck-tile-criterion {
  font-size: 12px;
  color: var(--accent-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.deck-tile-actions {
  display: flex;
  gap: 8px;
}

.deck-tile-new-wrap {
  gap: 0;
}

.deck-tile-new {
  aspect-ratio: 2 / 3;
  border-radius: var(--radius);
  border: 2px dashed var(--outline);
  background: none;
  color: var(--faint);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.deck-tile-new:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.deck-tile-cover-empty {
  border-style: dashed;
}

.deck-tile-new-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.deck-tile-new-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.deck-grid .scroll-sentinel {
  grid-column: 1 / -1;
}

.cover-thumb {
  flex: none;
  width: 48px;
  height: 68px;
  border-radius: var(--radius-sm);
  object-fit: cover;
  background: var(--surface-raised);
}

.cover-thumb-lg {
  width: 64px;
  height: 90px;
}

.deck-sublabel {
  color: var(--muted);
  font-size: 14px;
}

.create-deck-error {
  margin-top: -8px;
  margin-bottom: 16px;
}

.rename-btn {
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--muted);
  font-family: var(--font-sans);
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
}

.rename-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.remove-btn {
  flex: none;
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--fail);
  background: transparent;
  color: var(--fail);
  font-family: var(--font-sans);
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
}

.remove-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.deck-rename-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.export-block {
  margin-top: 24px;
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border);
}

.catalog-block {
  margin-bottom: 16px;
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border);
}
.catalog-block h3 {
  margin: 0 0 10px;
  font-size: 16px;
  font-weight: 800;
}
.export-block h3 {
  margin: 0 0 10px;
  font-size: 16px;
  font-weight: 800;
}

.export-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.path-input {
  flex: 1;
  min-width: 220px;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
}

.path-input:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--muted);
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
}

.export-btn {
  flex: none;
  padding: 10px 18px;
  border-radius: var(--radius-pill);
  border: none;
  background: var(--accent);
  color: var(--accent-ink);
  font-family: var(--font-sans);
  font-weight: 800;
  cursor: pointer;
}

.export-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.export-summary {
  margin: 10px 0 0;
  color: var(--muted);
  font-size: 14px;
}

.export-error {
  margin: 10px 0 0;
  color: var(--fail);
  font-size: 14px;
}

.add-card-block {
  margin-bottom: 16px;
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border);
}

.add-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.add-card-head-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.add-card-block h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
}

.add-card-group-label {
  margin: 10px 0 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--muted);
}

.add-card-results {
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.add-card-result-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
}

.add-card-result-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.add-card-btn {
  padding: 6px 14px;
  font-size: 13px;
}

.added-badge {
  flex: none;
  padding: 4px 12px;
  border-radius: var(--radius-pill);
  background: var(--pass);
  color: var(--pass-ink);
  font-size: 13px;
  font-weight: 700;
}

.inspector-back {
  display: none;
}

/* 50h: same breakpoint as .study-grid. Placed last so it wins the
   source-order tiebreak. On a phone the document scrolls rather than the
   panes, and a selected card opens as a full page over the list, as on
   /cards. */
@media (max-width: 820px) {
  .decks-header {
    gap: 10px;
    min-height: 0;
    padding: 12px 12px 10px;
  }

  .header-spacer {
    display: none;
  }

  .decks-header .search-input {
    width: 100%;
    max-width: none;
  }

  /* The list: the title shares its row with Study all and Listen all, then
     the search, then the three tabs across the full width. */
  .decks-header-grid {
    grid-template-columns: minmax(0, 1fr) auto auto;
  }

  .decks-header-grid .header-center,
  .decks-header-grid .header-controls {
    display: contents;
  }

  .decks-header-grid h1 {
    grid-area: 1 / 1;
  }

  .decks-header-grid .study-all-btn,
  .decks-header-grid .study-theme-btn {
    padding: 6px 14px;
    font-size: 12px;
  }

  .decks-header-grid .study-all-btn {
    grid-area: 1 / 2;
  }

  .decks-header-grid .study-theme-btn {
    grid-area: 1 / 3;
  }

  .decks-header-grid .search-input {
    grid-column: 1 / -1;
  }

  .decks-header-grid .tab-seg {
    grid-column: 1 / -1;
  }

  .decks-header-grid .tab-seg-btn {
    flex: 1;
  }

  /* A deck: Back, the search, then its study links in a strip that scrolls
     sideways out from under the screen edges. */
  .decks-header-detail {
    grid-template-columns: minmax(0, 1fr);
  }

  .decks-header-detail .header-center {
    flex-wrap: wrap;
    gap: 10px;
  }

  .decks-header-detail .header-controls {
    flex: 1 1 100%;
    gap: 6px;
    min-width: 0;
    margin: 0 -12px;
    padding: 0 12px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .decks-header-detail .header-controls::-webkit-scrollbar {
    display: none;
  }

  .decks-header-detail .study-all-btn,
  .decks-header-detail .study-theme-btn {
    padding: 6px 14px;
    font-size: 12px;
  }

  .decks-body,
  .list-pane {
    overflow: visible;
    padding: 14px 12px 20px;
  }

  .deck-detail-body {
    grid-template-columns: 1fr;
  }

  .pane-resizer {
    display: none;
  }

  .inspector {
    display: none;
    border-left: none;
  }

  .deck-detail-body.has-selection .inspector {
    position: fixed;
    inset: 0 0 var(--tabbar-space);
    z-index: calc(var(--z-chrome) - 1);
    display: block;
    padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) 0 env(safe-area-inset-left, 0px);
    background: var(--bg);
    overscroll-behavior: contain;
  }

  .deck-detail-body.has-selection .inspector:has(.player-card.expanded) {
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
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
  }

  .path-input {
    min-width: 0;
  }

  .add-card-block .path-input {
    box-sizing: border-box;
    width: 100%;
  }
}

/* Phones: three posters a row rather than two, so a screen shows more than
   a couple of decks, with names allowed a second line. */
@media (max-width: 640px) {
  .deck-grid {
    grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
    gap: 16px 10px;
  }

  .deck-tile {
    gap: 6px;
    min-width: 0;
  }

  .deck-tile-monogram-letter {
    font-size: 34px;
  }

  .deck-tile-due {
    top: 6px;
    right: 6px;
    padding: 1px 7px;
    font-size: 10px;
  }

  .deck-tile-label {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    font-size: 13px;
    line-height: 1.25;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .deck-tile-count,
  .deck-tile-criterion {
    font-size: 11px;
  }

  .deck-tile-actions {
    gap: 4px;
  }

  .deck-tile-actions button,
  .deck-rename-form button {
    flex: 1 1 auto;
    padding: 4px 8px;
    font-size: 11px;
  }

  /* Creating a deck needs room the poster's column cannot give. */
  .deck-tile-new-wrap:has(.deck-tile-new-form) {
    grid-column: 1 / -1;
  }

  .deck-tile-new-wrap .deck-tile-cover-empty {
    display: none;
  }

  .deck-tile-new {
    font-size: 12px;
  }
}
</style>
