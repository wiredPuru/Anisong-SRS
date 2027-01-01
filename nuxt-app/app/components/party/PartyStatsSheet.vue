<script setup lang="ts">
const props = defineProps<{ kind: "players" | "songs" }>();

interface StatPlayer {
  key: string;
  name: string;
  sessions: number;
  points: number;
  songs: number;
  average: number;
  counted: { sessions: number; points: number; songs: number };
  also: { key: string; name: string }[];
}
interface StatSong {
  key: string;
  anime: string;
  song: string;
  artist: string;
  plays: number;
  counted: { plays: number };
  lastPlayed: string | null;
}
interface Sheet {
  players: StatPlayer[];
  songs: StatSong[];
}
type PlayerNumber = "sessions" | "points" | "average" | "songs";

const BASE = "/api/party/host/stats";
const PLAYER_COLUMNS: { id: PlayerNumber; label: string }[] = [
  { id: "sessions", label: "Sessions" },
  { id: "points", label: "Points" },
  { id: "average", label: "Average a session" },
  { id: "songs", label: "Songs played" },
];
const ROWS_AT_ONCE = 200;

const sheet = ref<Sheet | null>(null);
const error = ref<string | null>(null);
const busy = ref(false);
const query = ref("");
const shown = ref(ROWS_AT_ONCE);
const sort = ref<{ column: string; up: boolean }>({ column: "points", up: false });
const combining = ref<{ key: string; name: string; into: string } | null>(null);
const table = useTemplateRef<HTMLTableElement>("table");

async function ask(work: () => Promise<Sheet>) {
  if (busy.value) return;
  busy.value = true;
  error.value = null;
  try {
    sheet.value = await work();
  } catch (err) {
    error.value = extractErrorMessage(err, "That didn't go through.");
  } finally {
    busy.value = false;
  }
}
const put = (path: string, body: object) => ask(() => $fetch<Sheet>(`${BASE}${path}`, { method: "PUT", body }));
onMounted(() => void ask(() => $fetch<Sheet>(BASE)));

watch(() => props.kind, (kind) => {
  sort.value = { column: kind === "players" ? "points" : "plays", up: false };
  query.value = "";
  error.value = combining.value = null;
}, { immediate: true });
watch([query, () => props.kind], () => (shown.value = ROWS_AT_ONCE));

const isText = (column: string) => ["name", "anime", "song", "artist"].includes(column);
/** A column of names starts at A, one of numbers at the highest. */
function sortBy(column: string) {
  sort.value = { column, up: sort.value.column === column ? !sort.value.up : isText(column) };
}
const sorted = <T extends object>(rows: T[]): T[] => {
  const { column, up } = sort.value;
  const value = (row: T) => (row as Record<string, unknown>)[column] ?? "";
  const order = (a: T, b: T) => (typeof value(a) === "number" ? Number(value(a)) - Number(value(b)) : String(value(a)).localeCompare(String(value(b))));
  return [...rows].sort((a, b) => (up ? order(a, b) : order(b, a)));
};
const matches = (...texts: string[]) => texts.join(" ").toLowerCase().includes(query.value.trim().toLowerCase());
const players = computed(() => sorted((sheet.value?.players ?? []).filter((row) => matches(row.name, ...row.also.map((name) => name.name)))));
const songs = computed(() => sorted((sheet.value?.songs ?? []).filter((row) => matches(row.anime, row.song, row.artist))));
const ariaSort = (column: string) => (sort.value.column === column ? (sort.value.up ? "ascending" : "descending") : "none");

const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().toLowerCase();
function rename(player: StatPlayer, input: HTMLInputElement) {
  const name = input.value.trim();
  input.value = player.name;
  if (!name || name === player.name) return;
  const other = sheet.value!.players.find((row) => row.key !== player.key && [row, ...row.also].some((known) => sameName(known.name, name)));
  if (other) combining.value = { key: player.key, name: player.name, into: other.name };
  else void put("/name", { key: player.key, name });
}
async function combine() {
  const { key, into } = combining.value!;
  await put("/name", { key, name: into });
  combining.value = null;
}
const split = (key: string) => ask(() => $fetch<Sheet>(`${BASE}/name`, { method: "DELETE", body: { key } }));
const invalid = () => (error.value = "Type a number.");

/** Enter and the arrow keys move between rows, as in a spreadsheet. */
function move(event: KeyboardEvent) {
  const input = event.target as HTMLElement;
  const step = event.key === "ArrowUp" ? -1 : ["ArrowDown", "Enter"].includes(event.key) ? 1 : 0;
  if (!step || !(input instanceof HTMLInputElement)) return;
  event.preventDefault();
  const column = input.closest("td")!.cellIndex;
  const row = input.closest("tr")!;
  const next = table.value?.rows[row.rowIndex + step]?.cells[column]?.querySelector("input");
  if (next) next.focus();
  else input.blur();
}
const dateOf = (at: string | null) => (at ? new Date(at).toLocaleDateString([], { dateStyle: "medium" }) : "-");
</script>

<template>
  <div class="sheet">
    <div class="tools">
      <input v-model="query" class="find" type="search" autocomplete="off" :placeholder="kind === 'players' ? 'Find a player' : 'Find a show, song or artist'" :aria-label="kind === 'players' ? 'Find a player' : 'Find a song'" />
      <p class="hint">Click a number to type over it; new games add to it. Clear the cell to go back to what was counted.<template v-if="kind === 'players'"> Type another player's name over a name to combine the two.</template></p>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div v-if="combining" class="combine" role="alert">
      <span>Count {{ combining.name }} and {{ combining.into }} as one player, in later games too?</span>
      <button type="button" class="btn primary" :disabled="busy" @click="combine">Combine</button>
      <button type="button" class="btn" @click="combining = null">Cancel</button>
    </div>

    <p v-if="!sheet && !error" class="hint">Loading...</p>
    <p v-else-if="sheet && !sheet[kind].length" class="hint">Nothing here yet. It fills in as games are saved.</p>
    <p v-else-if="sheet && !(kind === 'players' ? players : songs).length" class="hint">Nothing matches.</p>
    <div v-else-if="sheet" class="scroll">
      <table ref="table" @keydown="move">
        <template v-if="kind === 'players'">
          <thead>
            <tr>
              <th :aria-sort="ariaSort('name')"><button type="button" @click="sortBy('name')">Player</button></th>
              <th v-for="column in PLAYER_COLUMNS" :key="column.id" class="number" :aria-sort="ariaSort(column.id)"><button type="button" @click="sortBy(column.id)">{{ column.label }}</button></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="player in players" :key="player.key">
              <td>
                <input class="name" maxlength="24" autocomplete="off" :value="player.name" :aria-label="`Name of ${player.name}`" @keydown.esc.stop="($event.target as HTMLInputElement).value = player.name" @change="rename(player, $event.target as HTMLInputElement)" />
                <span v-if="player.also.length" class="also">
                  Also
                  <button v-for="name in player.also" :key="name.key" type="button" class="also-name" :disabled="busy" :title="`Count ${name.name} on its own again`" :aria-label="`Count ${name.name} on its own again`" @click="split(name.key)">{{ name.name }} ✕</button>
                </span>
              </td>
              <td v-for="column in PLAYER_COLUMNS" :key="column.id">
                <PartyStatCell
                  :value="player[column.id]"
                  :counted="column.id === 'average' ? undefined : player.counted[column.id]"
                  :label="`${column.label}, ${player.name}`"
                  @set="put('', { kind: 'player', key: player.key, field: column.id, value: $event })"
                  @invalid="invalid"
                />
              </td>
            </tr>
          </tbody>
        </template>
        <template v-else>
          <thead>
            <tr>
              <th :aria-sort="ariaSort('anime')"><button type="button" @click="sortBy('anime')">Show</button></th>
              <th :aria-sort="ariaSort('song')"><button type="button" @click="sortBy('song')">Song</button></th>
              <th :aria-sort="ariaSort('artist')"><button type="button" @click="sortBy('artist')">Artist</button></th>
              <th class="number" :aria-sort="ariaSort('plays')"><button type="button" @click="sortBy('plays')">Times played</button></th>
              <th class="number" :aria-sort="ariaSort('lastPlayed')"><button type="button" @click="sortBy('lastPlayed')">Last played</button></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="song in songs.slice(0, shown)" :key="song.key">
              <td class="text">{{ song.anime }}</td>
              <td class="text">{{ song.song }}</td>
              <td class="text">{{ song.artist }}</td>
              <td><PartyStatCell :value="song.plays" :counted="song.counted.plays" :label="`Times played, ${song.song}`" @set="put('', { kind: 'song', key: song.key, field: 'plays', value: $event })" @invalid="invalid" /></td>
              <td class="text date">{{ dateOf(song.lastPlayed) }}</td>
            </tr>
          </tbody>
        </template>
      </table>
    </div>
    <button v-if="kind === 'songs' && songs.length > shown" type="button" class="btn more" @click="shown += ROWS_AT_ONCE">Show more ({{ songs.length - shown }})</button>
  </div>
</template>

<style scoped>
.sheet {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
}

.tools .hint {
  flex: 1 1 320px;
}

.find {
  flex: 0 1 260px;
  min-width: 0;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 16px;
}

.hint,
.error {
  margin: 0;
  font-size: 14px;
}

.hint {
  color: var(--muted);
}

.error {
  color: var(--fail);
  font-weight: 700;
}

.combine {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border: 1px solid var(--accent);
  border-radius: var(--radius-sm);
}

.btn {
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

.more {
  align-self: center;
}

.scroll {
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 15px;
}

th,
td {
  padding: 0;
  border-bottom: 1px solid var(--border);
}

th + th,
td + td {
  border-left: 1px solid var(--border);
}

tr:last-child td {
  border-bottom: none;
}

th button {
  width: 100%;
  padding: 10px;
  border: none;
  background: none;
  color: var(--muted);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}

th.number button {
  text-align: right;
}

th:not([aria-sort="none"]) button {
  color: var(--accent);
}

th[aria-sort="ascending"] button::after {
  content: " \2191";
}

th[aria-sort="descending"] button::after {
  content: " \2193";
}

.text {
  min-width: 130px;
  padding: 8px 10px;
  overflow-wrap: anywhere;
}

.date {
  min-width: 0;
  text-align: right;
  white-space: nowrap;
}

.name {
  box-sizing: border-box;
  width: 100%;
  min-width: 140px;
  padding: 8px 10px;
  border: none;
  background: none;
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 15px;
  font-weight: 700;
}

.name:hover {
  background: var(--surface-raised);
}

.also {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 0 10px 8px;
  color: var(--muted);
  font-size: 13px;
}

.also-name {
  padding: 2px 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: none;
  color: var(--text);
  font: inherit;
  cursor: pointer;
}
</style>
