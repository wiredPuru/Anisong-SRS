<script setup lang="ts">
import { moveItem } from "~/utils/partySetOrder";

/** One set list open for editing: its name, its songs in order, and a search to add more. */
interface SetSong {
  id: number;
  animeTitle: string;
  songTitle: string;
  artistName: string;
  themeSlot: string;
  inLibrary: boolean;
}
/** An answer read from a video that no song was found for. */
interface MissingSong {
  number: number;
  animeTitle: string | null;
  themeSlot: string | null;
  songTitle: string | null;
  artistName: string | null;
}
interface SetList {
  id: number;
  name: string;
  songs: SetSong[];
  missing: MissingSong[];
}
interface SongResult {
  cardId?: number;
  annSongId?: number;
  animeTitle: string;
  songTitle: string;
  artistName: string;
  themeSlot: string;
}

const props = defineProps<{ setListId: number }>();
const emit = defineEmits<{ gone: [] }>();

const BASE = "/api/party/host/set-lists";
const setList = ref<SetList | null>(null);
const name = ref("");
const busy = ref(false);
const error = ref<string | null>(null);

onMounted(async () => {
  try {
    show((await $fetch<{ setList: SetList }>(BASE, { query: { id: props.setListId } })).setList);
  } catch {
    emit("gone");
  }
});

function show(next: SetList | null) {
  if (!next) return emit("gone");
  setList.value = next;
  if (!name.value) name.value = next.name;
}

async function act(work: () => Promise<void>): Promise<boolean> {
  if (busy.value) return false;
  busy.value = true;
  error.value = null;
  try {
    await work();
    return true;
  } catch (err) {
    error.value = extractErrorMessage(err, "That didn't go through.");
    return false;
  } finally {
    busy.value = false;
  }
}

const renamed = computed(() => setList.value !== null && name.value.trim() !== "" && name.value.trim() !== setList.value.name);
const rename = () =>
  act(async () => {
    const wanted = name.value.trim();
    await $fetch(BASE, { method: "PATCH", body: { id: props.setListId, name: wanted } });
    if (setList.value) setList.value.name = wanted;
  });

const query = ref("");
const library = ref<SongResult[]>([]);
const catalog = ref<SongResult[]>([]);
const searching = ref(false);
const searched = ref(false);
const catalogFailed = ref(false);
const added = ref(new Set<string>());
const requests = createLatestRequest();
let debounce: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(debounce));

function onInput() {
  clearTimeout(debounce);
  debounce = setTimeout(search, 300);
}

async function search() {
  const q = query.value.trim();
  const isCurrent = requests.start();
  if (q.length < 2) {
    library.value = catalog.value = [];
    searching.value = searched.value = catalogFailed.value = false;
    return;
  }
  searching.value = true;
  try {
    const found = await $fetch<{ library: SongResult[]; catalog: SongResult[]; catalogFailed: boolean }>(`${BASE}/search`, { query: { q } });
    if (!isCurrent()) return;
    library.value = found.library;
    catalog.value = found.catalog;
    catalogFailed.value = found.catalogFailed;
    searched.value = true;
  } catch (err) {
    if (isCurrent()) error.value = extractErrorMessage(err, "Couldn't search right now.");
  } finally {
    if (isCurrent()) searching.value = false;
  }
}

const groups = computed(() =>
  [
    { heading: "Your library", rows: library.value },
    { heading: "Everywhere else", rows: catalog.value },
  ].filter((group) => group.rows.length),
);
const keyOf = (song: SongResult) => (song.cardId ? `card:${song.cardId}` : `song:${song.annSongId}`);
const nameOf = (song: SetSong | SongResult) => [song.animeTitle, song.themeSlot, song.songTitle].join("\n");
const inList = computed(() => new Set(setList.value?.songs.map(nameOf)));
// The library and the catalog can title a show differently, so what was just added is remembered as well.
const isAdded = (song: SongResult) => added.value.has(keyOf(song)) || inList.value.has(nameOf(song));
/** The missing song the search is for: what is added next takes its place in the order. */
const filling = ref<number | null>(null);
const searchEl = useTemplateRef<HTMLInputElement>("searchEl");
function lookUp(song: MissingSong) {
  filling.value = song.number;
  query.value = song.songTitle ?? song.animeTitle ?? "";
  clearTimeout(debounce);
  void search();
  searchEl.value?.focus();
}
const missingLine = (song: MissingSong) =>
  [song.themeSlot === "IN" ? "Insert" : song.themeSlot, song.songTitle, song.artistName && `by ${song.artistName}`].filter(Boolean).join(" · ") || "Only the anime was shown";
const listEl = useTemplateRef<HTMLElement>("listEl");

async function add(song: SongResult) {
  const missing = filling.value ?? undefined;
  const ok = await act(async () => {
    const { cardId, annSongId } = song;
    show((await $fetch<{ setList: SetList }>(`${BASE}/songs`, { method: "POST", body: { id: props.setListId, cardId, annSongId, missing } })).setList);
  });
  if (!ok) return;
  added.value = new Set(added.value).add(keyOf(song));
  if (missing !== undefined) {
    filling.value = null;
    return;
  }
  await nextTick();
  listEl.value?.scrollTo({ top: listEl.value.scrollHeight });
}

const remove = (song: SetSong) =>
  act(async () => {
    show((await $fetch<{ setList: SetList }>(`${BASE}/songs`, { method: "DELETE", body: { id: props.setListId, songId: song.id } })).setList);
    added.value = new Set();
  });

const skip = (song: MissingSong) =>
  act(async () => {
    show((await $fetch<{ setList: SetList }>(`${BASE}/songs`, { method: "DELETE", body: { id: props.setListId, missing: song.number } })).setList);
    if (filling.value === song.number) filling.value = null;
  });

async function move(from: number, to: number) {
  const list = setList.value;
  if (!list || busy.value) return;
  const before = list.songs;
  const songs = moveItem(before, from, to);
  if (songs === before) return;
  list.songs = songs;
  const ok = await act(async () => {
    show((await $fetch<{ setList: SetList }>(`${BASE}/songs`, { method: "PUT", body: { id: props.setListId, order: songs.map((song) => song.id) } })).setList);
  });
  if (!ok && setList.value) setList.value.songs = before;
}

const dragFrom = ref<number | null>(null);
const dragOver = ref<number | null>(null);
function onDrop(to: number) {
  const from = dragFrom.value;
  dragFrom.value = dragOver.value = null;
  if (from !== null) void move(from, to);
}

const line = (song: { songTitle: string; artistName: string; themeSlot: string }) => `${formatThemeSlotLabel(song.themeSlot)} · ${song.songTitle} by ${song.artistName}`;
</script>

<template>
  <p v-if="!setList" class="hint">Loading...</p>
  <div v-else class="editor">
    <form class="name-row" @submit.prevent="rename">
      <input v-model="name" class="field" type="text" maxlength="60" aria-label="Set list name" />
      <button v-if="renamed" type="submit" class="btn primary" :disabled="busy">Save name</button>
    </form>
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <section v-if="setList.missing.length" class="column missing">
      <h3 class="heading">Not found yet ({{ setList.missing.length }})</h3>
      <p class="hint">The video named these, but no song was a sure match. Look one up and add the right song: it goes where the video had it.</p>
      <ul class="rows">
        <li v-for="song in setList.missing" :key="song.number" class="row" :class="{ filling: filling === song.number }">
          <span class="number">{{ song.number }}</span>
          <span class="text">
            <span class="anime">{{ song.animeTitle ?? song.songTitle }}</span>
            <span class="hint">{{ missingLine(song) }}</span>
          </span>
          <button type="button" class="btn" :disabled="busy" :aria-label="`Look up number ${song.number}`" @click="lookUp(song)">Look up</button>
          <button type="button" class="btn" :disabled="busy" :aria-label="`Skip number ${song.number}`" @click="skip(song)">Skip</button>
        </li>
      </ul>
    </section>

    <div class="columns">
      <section class="column">
        <h3 class="heading">Songs in order ({{ setList.songs.length }})</h3>
        <p v-if="!setList.songs.length" class="hint">Nothing here yet. Search for a song to add it.</p>
        <ol v-else ref="listEl" class="rows">
          <li
            v-for="(song, index) in setList.songs"
            :key="song.id"
            class="row"
            :class="{ dragging: dragFrom === index, 'drop-above': dragOver === index && dragFrom !== null && dragFrom > index, 'drop-below': dragOver === index && dragFrom !== null && dragFrom < index }"
            draggable="true"
            @dragstart="dragFrom = index"
            @dragover.prevent="dragOver = index"
            @drop.prevent="onDrop(index)"
            @dragend="dragFrom = dragOver = null"
          >
            <span class="number">{{ index + 1 }}</span>
            <span class="text">
              <span class="anime">{{ song.animeTitle }}</span>
              <span class="hint">{{ line(song) }}</span>
            </span>
            <button type="button" class="icon" :disabled="busy || index === 0" :aria-label="`Move ${song.songTitle} up`" @click="move(index, index - 1)">&#9650;</button>
            <button type="button" class="icon" :disabled="busy || index === setList.songs.length - 1" :aria-label="`Move ${song.songTitle} down`" @click="move(index, index + 1)">&#9660;</button>
            <button type="button" class="icon" :disabled="busy" :aria-label="`Remove ${song.songTitle}`" @click="remove(song)">&#10005;</button>
          </li>
        </ol>
      </section>

      <section class="column">
        <h3 class="heading">Add songs</h3>
        <p v-if="filling !== null" class="hint" role="status">
          Pick the song for number {{ filling }}.
          <button type="button" class="link" @click="filling = null">Never mind</button>
        </p>
        <input ref="searchEl" v-model="query" class="field" type="search" autocomplete="off" placeholder="Anime, song or artist" aria-label="Search for a song to add" @input="onInput" />
        <p v-if="searching" class="hint" role="status">Searching...</p>
        <p v-else-if="searched && !groups.length" class="hint">Nothing matches that.</p>
        <p v-if="searched && catalogFailed" class="hint">Only your library was searched: songs from elsewhere need online mode and a connection.</p>
        <div v-if="groups.length" class="rows">
          <template v-for="group in groups" :key="group.heading">
            <h4 class="subheading">{{ group.heading }}</h4>
            <div v-for="song in group.rows" :key="keyOf(song)" class="row">
              <span class="text">
                <span class="anime">{{ song.animeTitle }}</span>
                <span class="hint">{{ line(song) }}</span>
              </span>
              <button type="button" class="btn" :disabled="busy || isAdded(song)" :aria-label="`Add ${song.songTitle}`" @click="add(song)">{{ isAdded(song) ? "Added" : "Add" }}</button>
            </div>
          </template>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.editor,
.column {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}

.name-row {
  display: flex;
  gap: 8px;
}

.field {
  flex: 1;
  min-width: 0;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 16px;
}

.column > .field {
  flex: none;
}

.heading,
.subheading,
.hint,
.error {
  margin: 0;
}

.heading {
  font-family: var(--font-display);
  font-size: 16px;
}

.subheading {
  padding: 8px 10px 2px;
  color: var(--muted);
  font-size: 13px;
}

.hint {
  color: var(--muted);
  font-size: 13px;
}

.error {
  color: var(--fail);
  font-weight: 700;
  font-size: 14px;
}

.rows {
  max-height: min(460px, 52vh);
  margin: 0;
  padding: 0;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  list-style: none;
}

.row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
}

.row + .row {
  border-top: 1px solid var(--border);
}

.missing .rows {
  max-height: min(240px, 30vh);
}

.row.filling {
  box-shadow: inset 3px 0 0 var(--accent);
}

.link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.row[draggable] {
  cursor: grab;
}

.row.dragging {
  opacity: 0.45;
}

.row.drop-above {
  box-shadow: inset 0 3px 0 var(--accent);
}

.row.drop-below {
  box-shadow: inset 0 -3px 0 var(--accent);
}

.number {
  min-width: 2.2ch;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow-wrap: anywhere;
}

.anime {
  font-weight: 700;
  font-size: 14px;
}

.icon {
  flex: none;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: var(--radius-sm);
  background: none;
  color: var(--muted);
  font-size: 13px;
  cursor: pointer;
}

.icon:hover:not(:disabled) {
  background: var(--surface-raised);
  color: var(--text);
}

.btn {
  flex: none;
  padding: 8px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.btn.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
}

.btn:disabled,
.icon:disabled {
  opacity: 0.45;
  cursor: default;
}

@media (max-width: 760px) {
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
