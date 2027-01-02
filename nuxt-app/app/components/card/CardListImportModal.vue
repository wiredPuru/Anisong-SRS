<script setup lang="ts">
import { importAnimeBatch, type ImportBatchProgress, type ImportBatchResult, type ImportOneResult } from "~/utils/importAnimeBatch";
import { LIST_THEME_TYPES, startingSongChoice, summarizeListImport, toggleThemeType, type ListDeck, type ListSongChoice, type ShowState } from "~/utils/listImport";

// Imports a user's Completed shows: all of them, the ticked ones, or songs
// picked by hand from a single show. Opened from Cards and from Decks.
const props = defineProps<{ open: boolean; asDeck?: boolean }>();
const emit = defineEmits<{ close: []; imported: [] }>();

const { offlineMode } = useNetworkMode();
const usernames = reactive({ aniList: "", mal: "" });
const list = useCompletedListImport();
const { loading, results } = list;
const shows = computed(() => results.value ?? []);

const choice = ref<ListSongChoice>(startingSongChoice(false));
const hasDefaultDownloadFolder = ref(false);
const settingsLoaded = ref(false);

const intoDeck = ref(props.asDeck);
const listOwner = ref<{ aniList?: string; mal?: string }>({});
const listDeck = ref<ListDeck | null>(null);
const usedDeck = ref<{ deckId: number; name: string; created: boolean } | null>(null);
const problem = ref<string | null>(null);

const unticked = ref(new Set<number>());
const states = ref(new Map<number, ShowState>());
const ticked = computed(() => shows.value.filter((show) => !unticked.value.has(show.aniListId)).map((show) => show.aniListId));

const running = ref(false);
const stopping = ref(false);
const waiting = ref(false);
const runIds = ref<number[]>([]);
const progress = ref<ImportBatchProgress | null>(null);
const summary = ref<ImportBatchResult | null>(null);
const canLoad = computed(() => !running.value && !loading.value && (usernames.aniList.trim() !== "" || usernames.mal.trim() !== ""));
const canImport = computed(() => !running.value && !loading.value && ticked.value.length > 0 && choice.value.themeTypes.length > 0);
const importLabel = computed(() => {
  if (running.value) return "Importing...";
  const count = ticked.value.length;
  return `Import ${count > 1 && count === shows.value.length ? "all " : ""}${count} show${count === 1 ? "" : "s"}`;
});

// The song sites lift their limits within a minute, and AniList's outlasts the first three waits.
const RETRY_WAITS_MS = [5_000, 15_000, 45_000, 15_000];

const OUTAGE = "is not answering right now, so this list cannot be loaded. Please try again later.";
const sourceProblem = (source: { label: string; error: string | null; unavailable: boolean }) =>
  source.unavailable ? `${source.label} ${OUTAGE}` : source.error && `${source.label}: ${source.error}`;
const foundNothing = computed(() => results.value !== null && !loading.value && shows.value.length === 0 && Object.values(list.sources).every((source) => !source.error));

watch(() => props.open, async (open) => {
  if (!open || settingsLoaded.value) return;
  try {
    const settings = await $fetch<{ includeInsertSongs: boolean; defaultDownloadFolder: string | null }>("/api/media-library");
    choice.value = startingSongChoice(settings.includeInsertSongs);
    hasDefaultDownloadFolder.value = Boolean(settings.defaultDownloadFolder);
    settingsLoaded.value = true;
  } catch {
    // The choices above still work; only their starting values come from Settings.
  }
}, { immediate: true });

async function load() {
  if (!canLoad.value || offlineMode.value === true) return;
  unticked.value = new Set();
  states.value = new Map();
  summary.value = null;
  problem.value = null;
  listDeck.value = null;
  const names = { ...usernames };
  await list.run(names);
  // A list that is only down for now still counts, so its deck is found again later.
  const owner = (["aniList", "mal"] as const).filter((site) => list.sources[site].status === "done" || list.sources[site].unavailable);
  listOwner.value = Object.fromEntries(owner.map((site) => [site, names[site].trim()]));
  await findDeck();
}

async function findDeck() {
  try {
    listDeck.value = shows.value.length ? await $fetch<ListDeck>("/api/decks/from-list", { query: listOwner.value }) : null;
  } catch {
    listDeck.value = null;
  }
}

function setTick(aniListId: number, on: boolean) {
  const next = new Set(unticked.value);
  if (on) next.delete(aniListId);
  else next.add(aniListId);
  unticked.value = next;
}

const untickWhere = (test: (show: (typeof shows.value)[number]) => boolean) => {
  unticked.value = new Set(shows.value.filter(test).map((show) => show.aniListId));
};

// A finished show is unticked, so importing again only takes what is left.
function onShow(aniListId: number, result: ImportOneResult | null) {
  states.value = new Map(states.value).set(aniListId, result ? { added: result.added, cards: result.added + result.alreadyAdded, toDeck: result.addedToDeck ?? 0 } : "failed");
  if (result) setTick(aniListId, false);
}

async function importTicked() {
  if (!canImport.value) return;
  running.value = true;
  stopping.value = false;
  summary.value = null;
  problem.value = null;
  usedDeck.value = null;
  runIds.value = ticked.value;
  const songs = { ...choice.value };
  try {
    if (intoDeck.value && listDeck.value) usedDeck.value = await $fetch("/api/decks/from-list", { method: "POST", body: listOwner.value });
    summary.value = await importAnimeBatch(
      runIds.value,
      (aniListId, lastTry) => $fetch<ImportOneResult>("/api/lookup/import-cards", { method: "POST", body: { aniListId, ...songs, deckId: usedDeck.value?.deckId, requireAll: !lastTry } }),
      {
        shouldStop: () => stopping.value,
        onProgress: (value) => (progress.value = value),
        prepare: (aniListIds) => $fetch("/api/lookup/import-prepare", { method: "POST", body: { aniListIds } }),
        onShow,
        retryWaits: RETRY_WAITS_MS,
        onWait: (value) => (waiting.value = value),
      },
    );
    if (usedDeck.value?.created && !summary.value.addedToDeck) await $fetch("/api/decks", { method: "DELETE", body: { id: usedDeck.value.deckId } });
  } catch {
    problem.value = "The deck could not be made. Please try again.";
  } finally {
    await findDeck();
    running.value = false;
    progress.value = null;
    emit("imported");
  }
}

const currentTitle = computed(() => shows.value.find((show) => show.aniListId === runIds.value[progress.value?.done ?? 0])?.titleRomaji ?? null);

const pendingCardPreview = useState<unknown>("pendingCardPreview", () => null);
function showCard(card: unknown) {
  pendingCardPreview.value = card;
  emit("close");
  void navigateTo("/cards");
}

function close() {
  if (!running.value) emit("close");
}

function onKeydown(event: KeyboardEvent) {
  if (props.open && event.key === "Escape" && !event.isComposing) close();
}
onMounted(() => window.addEventListener("keydown", onKeydown));
onUnmounted(() => {
  window.removeEventListener("keydown", onKeydown);
  stopping.value = true;
});
</script>

<template>
  <div v-if="open" class="backdrop" @click.self="close">
    <div class="panel" role="dialog" aria-modal="true" aria-labelledby="list-import-title">
      <button type="button" class="close-btn" aria-label="Close" :disabled="running" @click="close">✕</button>
      <h2 id="list-import-title">Import a list</h2>
      <p class="subtitle">Add the songs of every show marked Completed on a public AniList or MyAnimeList list.</p>

      <OfflineNotice v-if="offlineMode === true" message="Importing a list needs online mode." />
      <template v-else>
        <form class="names" @submit.prevent="load">
          <input v-model="usernames.aniList" type="text" placeholder="AniList username" aria-label="AniList username" class="name-input" :disabled="running" />
          <input v-model="usernames.mal" type="text" placeholder="MyAnimeList username" aria-label="MyAnimeList username" class="name-input" :disabled="running" />
          <button type="submit" class="load-btn" :class="{ primary: !shows.length }" :disabled="!canLoad">{{ loading ? "Loading..." : "Load list" }}</button>
        </form>
        <template v-for="(source, provider) in list.sources" :key="provider">
          <ActivityStatus
            v-if="source.status === 'pending'"
            class="note"
            :label="`Fetching your ${source.label} Completed list`"
            :request-key="provider"
            :progress="list.activities[provider].progress.value"
            :revision="list.activities[provider].revision.value"
          />
          <p v-else-if="source.error" class="problem" role="alert">{{ sourceProblem(source) }}</p>
        </template>
        <p v-if="foundNothing" class="note">No completed anime found. That list may be empty, or set to private.</p>

        <template v-if="shows.length">
          <fieldset class="choices" :disabled="running">
            <legend>What to import</legend>
            <div class="kinds" role="group" aria-label="Kinds of songs">
              <button
                v-for="kind in LIST_THEME_TYPES"
                :key="kind.type"
                type="button"
                class="kind"
                :class="{ on: choice.themeTypes.includes(kind.type) }"
                :aria-pressed="choice.themeTypes.includes(kind.type)"
                @click="choice.themeTypes = toggleThemeType(choice.themeTypes, kind.type)"
              >
                {{ kind.label }}
              </button>
            </div>
            <label class="check">
              <input v-model="choice.skipRepeats" type="checkbox" />
              <span>Skip repeats <small>one card per song in each show</small></span>
            </label>
            <label class="check">
              <input v-model="choice.skipVersions" type="checkbox" />
              <span>Skip other versions <small>TV ver., remixes and the like, when the show has the normal one</small></span>
            </label>
            <label v-if="listDeck" class="check">
              <input v-model="intoDeck" type="checkbox" />
              <span v-if="listDeck.deckId === null">Import as a deck <small>makes "{{ listDeck.name }}" and adds it to My decks</small></span>
              <span v-else>Add to your deck <small>"{{ listDeck.name }}", made from this list, {{ listDeck.cardCount }} {{ listDeck.cardCount === 1 ? "card" : "cards" }} so far</small></span>
            </label>
          </fieldset>

          <div class="list-head">
            <strong>{{ ticked.length }} of {{ shows.length }} shows ticked</strong>
            <span class="tick-actions">
              <button type="button" class="link-btn" :disabled="running" @click="untickWhere(() => false)">Tick all</button>
              <button type="button" class="link-btn" :disabled="running" @click="untickWhere(() => true)">Untick all</button>
              <button type="button" class="link-btn" :disabled="running" @click="untickWhere((show) => show.cardCount > 0)">Only new shows</button>
            </span>
          </div>
          <div class="list">
            <CardImportListResults
              :results="shows"
              :has-default-download-folder="hasDefaultDownloadFolder"
              :unticked="unticked"
              :states="states"
              :disabled="running"
              @toggle="setTick($event, unticked.has($event))"
              @refresh="emit('imported')"
              @updated="emit('imported')"
              @preview="showCard"
            />
          </div>
        </template>

        <div class="footer">
          <div v-if="running && progress" class="run" role="status">
            <span class="run-text">{{ Math.min(progress.done + 1, progress.total) }} of {{ progress.total }} &middot; {{ waiting ? "A song site is busy, trying again shortly" : currentTitle }}</span>
            <progress class="bar" :value="progress.done" :max="progress.total" />
            <button type="button" class="plain-btn" :disabled="stopping" @click="stopping = true">{{ stopping ? "Stopping..." : "Stop" }}</button>
          </div>
          <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
          <p v-if="summary" class="summary" role="status">
            {{ summarizeListImport(summary, usedDeck) }}
            <NuxtLink v-if="usedDeck && listDeck?.deckId === usedDeck.deckId" :to="`/decks?type=created&id=${usedDeck.deckId}`" class="deck-link" @click="emit('close')">Open the deck</NuxtLink>
          </p>
          <p v-if="shows.length && !choice.themeTypes.length" class="note">Pick at least one kind of song.</p>
          <div v-if="shows.length" class="actions">
            <button type="button" class="plain-btn" :disabled="running" @click="close">{{ summary ? "Done" : "Cancel" }}</button>
            <button type="button" class="import-btn" :disabled="!canImport" @click="importTicked">{{ importLabel }}</button>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--scrim);
  backdrop-filter: blur(4px);
}

.panel {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 760px;
  max-height: 88vh;
  padding: 28px;
  border: 1px solid var(--outline);
  border-radius: calc(var(--radius) + 8px);
  background: var(--bg);
  box-shadow: var(--shadow-soft);
}

.close-btn {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 32px;
  height: 32px;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: var(--surface);
  color: var(--text);
  font-size: 14px;
  cursor: pointer;
}

h2 {
  margin: 0 40px 0 0;
  font-size: 20px;
  font-weight: 800;
}

.subtitle {
  margin: -4px 0 0;
  color: var(--muted);
  font-size: 14px;
}

.names {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.name-input {
  flex: 1 1 180px;
  min-width: 0;
  padding: 9px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  color: var(--text);
  font: 14px var(--font-sans);
}

.load-btn,
.plain-btn,
.import-btn {
  flex: none;
  padding: 8px 18px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--text);
  font: 700 14px var(--font-sans);
  cursor: pointer;
}

.import-btn,
.load-btn.primary {
  border-color: transparent;
  background: var(--accent-fill, var(--accent));
  color: var(--accent-ink);
}

button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.choices {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 18px;
  min-width: 0;
  margin: 0;
  padding: 10px 14px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

legend {
  padding: 0 6px;
  font-size: 13px;
  font-weight: 700;
}

.kinds {
  display: flex;
  flex: 1 1 100%;
  flex-wrap: wrap;
  gap: 8px;
}

.kind {
  padding: 6px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--muted);
  font: 700 13px var(--font-sans);
  cursor: pointer;
}

.kind.on {
  border-color: var(--accent);
  background: var(--surface-raised);
  color: var(--text);
}

.check {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.check small {
  color: var(--muted);
  font-size: 12px;
  font-weight: 400;
}

.list-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 14px;
  font-size: 14px;
}

.tick-actions {
  display: flex;
  gap: 14px;
}

.link-btn {
  padding: 0;
  border: none;
  background: transparent;
  color: var(--accent-secondary);
  font: 700 13px var(--font-sans);
  cursor: pointer;
}

.list {
  flex: 1 1 auto;
  min-height: 120px;
  padding-right: 4px;
  overflow-y: auto;
}

.note,
.problem,
.summary {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.problem {
  color: var(--fail);
}

.summary {
  padding: 10px 14px;
  border: 1px solid var(--pass);
  border-radius: var(--radius-sm);
  color: var(--text);
  font-size: 14px;
}

.deck-link {
  color: var(--accent-secondary);
  font-weight: 700;
}

.footer {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.footer:empty {
  display: none;
}

.run {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  font-weight: 700;
}

.run-text {
  flex: 0 1 46%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bar {
  flex: 1;
  min-width: 60px;
  accent-color: var(--accent);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

@media (max-width: 820px) {
  .panel {
    padding: 20px;
    overflow-y: auto;
  }

  .list {
    flex: none;
    overflow-y: visible;
  }

  .footer {
    position: sticky;
    bottom: -20px;
    z-index: 1;
    margin-bottom: -20px;
    padding: 12px 0 20px;
    border-top: 1px solid var(--border);
    background: var(--bg);
  }
}

@media (max-width: 640px) {
  .footer {
    bottom: calc(-20px - var(--safe-bottom));
    margin-bottom: calc(-20px - var(--safe-bottom));
    padding-bottom: calc(20px + var(--safe-bottom));
  }
}
</style>
