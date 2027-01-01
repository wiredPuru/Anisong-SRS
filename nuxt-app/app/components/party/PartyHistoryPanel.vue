<script setup lang="ts">
import type { PartySongScorer } from "~/composables/usePartyPlayer";

const props = defineProps<{ open: boolean; hasGame: boolean }>();
const emit = defineEmits<{ close: [] }>();

interface SessionRow {
  id: number;
  name: string | null;
  playedAt: string;
  songCount: number;
  players: { name: string; score: number }[];
}
interface SessionDetail extends SessionRow {
  songs: { number: number; anime: string; song: string; artist: string; slot: string; video: boolean; scorers: PartySongScorer[] }[];
}
type Tab = "sessions" | "players" | "songs";
type When = "now" | "next" | "end";

const BASE = "/api/party/host/sessions";
const TABS: { id: Tab; label: string }[] = [{ id: "sessions", label: "Sessions" }, { id: "players", label: "Players" }, { id: "songs", label: "Songs" }];
const tab = ref<Tab>("sessions");
const rows = ref<SessionRow[]>([]);
const loaded = ref(false);
const detail = ref<SessionDetail | null>(null);
const newName = ref("");
const busy = ref(false);
const note = ref<string | null>(null);
const error = ref<string | null>(null);
/** The session asking to be sure, and about what. */
const confirming = ref<{ id: number; what: "replay" | "delete" } | null>(null);
const asks = (row: SessionRow, what: "replay" | "delete") => confirming.value?.id === row.id && confirming.value.what === what;

const dateOf = (row: SessionRow) => new Date(row.playedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
const titleOf = (row: SessionRow) => row.name ?? dateOf(row);
const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
/** Nobody wins a game without a point. */
function winners({ players }: SessionRow): string | null {
  const best = players[0]?.score ?? 0;
  const names = players.filter((player) => player.score === best).map((player) => player.name);
  return best > 0 ? `${names.join(" & ")} won with ${best}` : null;
}
const summary = (row: SessionRow) =>
  [row.name ? dateOf(row) : null, count(row.songCount, "song"), count(row.players.length, "player"), winners(row)].filter(Boolean).join(" · ");
const placeOf = (score: number) => detail.value!.players.findIndex((player) => player.score === score) + 1;

async function act(work: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  note.value = error.value = null;
  try {
    await work();
    confirming.value = null;
  } catch (err) {
    error.value = extractErrorMessage(err, "That didn't go through.");
  } finally {
    busy.value = false;
  }
}

async function refresh() {
  rows.value = (await $fetch<{ sessions: SessionRow[] }>(BASE)).sessions;
  loaded.value = true;
}
watch(() => props.open, (open) => {
  if (!open) return;
  detail.value = confirming.value = null;
  void act(refresh);
});

function pick(next: Tab) {
  tab.value = next;
  confirming.value = note.value = error.value = null;
}

const show = (row: SessionRow) =>
  act(async () => {
    detail.value = await $fetch<SessionDetail>(BASE, { query: { id: row.id } });
    newName.value = detail.value.name ?? "";
  });

function back() {
  detail.value = confirming.value = null;
  void act(refresh);
}

const rename = () =>
  act(async () => {
    const { id } = detail.value!;
    await $fetch(BASE, { method: "PATCH", body: { id, name: newName.value } });
    detail.value = { ...detail.value!, name: newName.value.trim() || null };
  });

const remove = (row: SessionRow) =>
  act(async () => {
    await $fetch(BASE, { method: "DELETE", body: { id: row.id } });
    detail.value = null;
    await refresh();
  });

const queue = (row: SessionRow, when: When) =>
  act(async () => {
    const result = await $fetch<{ loaded: number; moved: number; skipped: number }>(`${BASE}/replay`, { method: "POST", body: { id: row.id, when } });
    const left = result.skipped ? ` ${count(result.skipped, "song")} had no clip that can play.` : "";
    if (when === "now" && !result.skipped) return emit("close");
    note.value = when === "now" ? `Playing those songs again.${left}` : `${count(result.loaded + result.moved, "song")} ${when === "next" ? "play next" : "added to the end of the queue"}.${left}`;
  });

function replay(row: SessionRow) {
  if (props.hasGame) confirming.value = { id: row.id, what: "replay" };
  else void queue(row, "now");
}
</script>

<template>
  <PartyHostDialog :open="open" title="Past sessions" big @close="emit('close')">
    <div v-if="!detail" class="tabs" role="group" aria-label="What to show">
      <button v-for="{ id, label } in TABS" :key="id" type="button" class="tab" :class="{ active: tab === id }" :aria-pressed="tab === id" @click="pick(id)">{{ label }}</button>
    </div>
    <PartyStatsSheet v-if="open && tab !== 'sessions'" :kind="tab" />
    <template v-else>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="note" class="hint" role="status">{{ note }}</p>

    <template v-if="detail">
      <button type="button" class="btn back" @click="back">&#8592; All sessions</button>
      <form class="row" @submit.prevent="rename">
        <input v-model="newName" class="field" maxlength="60" autocomplete="off" :placeholder="dateOf(detail)" aria-label="Name this session" />
        <button type="submit" class="btn" :disabled="busy || newName.trim() === (detail.name ?? '')">Save name</button>
      </form>
      <p class="hint">{{ summary(detail) }}</p>
    </template>
    <p v-else class="hint">Every game is saved when it ends. "Save session" in the queue saves one sooner.</p>

    <ul v-if="detail || rows.length" class="list">
      <li v-for="row in detail ? [detail] : rows" :key="row.id" class="item">
        <button v-if="!detail" type="button" class="text" @click="show(row)">
          <span class="name">{{ titleOf(row) }}</span>
          <span class="hint">{{ summary(row) }}</span>
        </button>
        <span v-if="asks(row, 'replay')" class="row">
          <span class="hint">This replaces the songs in the queue. Scores stay.</span>
          <button type="button" class="btn primary" :disabled="busy" @click="queue(row, 'now')">Replace and play</button>
          <button type="button" class="btn" @click="confirming = null">Cancel</button>
        </span>
        <span v-else-if="asks(row, 'delete')" class="row">
          <span class="hint">Delete this session for good?</span>
          <button type="button" class="btn danger" :disabled="busy" @click="remove(row)">Delete</button>
          <button type="button" class="btn" @click="confirming = null">Keep</button>
        </span>
        <span v-else class="row">
          <button type="button" class="btn primary" :disabled="busy" title="Play the same songs again, in the same order" @click="replay(row)">Replay</button>
          <button v-if="hasGame" type="button" class="btn" :disabled="busy" @click="queue(row, 'next')">Play next</button>
          <button v-if="hasGame" type="button" class="btn" :disabled="busy" @click="queue(row, 'end')">Add to end</button>
          <button type="button" class="btn" :aria-label="`Delete ${titleOf(row)}`" @click="confirming = { id: row.id, what: 'delete' }">Delete</button>
        </span>
      </li>
    </ul>
    <p v-else-if="loaded" class="hint">No saved sessions yet.</p>

    <template v-if="detail">
      <h3 class="heading">Final scores</h3>
      <ol class="scores">
        <li v-for="player in detail.players" :key="player.name">
          <span class="place">{{ placeOf(player.score) }}</span>
          <span class="who">{{ player.name }}</span>
          <strong>{{ player.score }}</strong>
        </li>
      </ol>
      <h3 class="heading">Songs</h3>
      <ol class="songs">
        <li v-for="entry in detail.songs" :key="entry.number">
          <span class="place">{{ entry.number }}</span>
          <div class="song">
            <strong>{{ entry.anime }}</strong>
            <span class="hint">{{ [entry.slot && formatThemeSlotLabel(entry.slot), entry.song, entry.artist].filter(Boolean).join(" · ") }}</span>
            <PartySongScorers :scorers="entry.scorers" />
          </div>
        </li>
      </ol>
    </template>
    </template>
  </PartyHostDialog>
</template>

<style scoped>
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.field {
  flex: 1 1 240px;
  min-width: 0;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 16px;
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

.btn.danger {
  border-color: var(--fail);
  color: var(--fail);
}

.btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.tabs,
.back {
  align-self: flex-start;
}

.tabs {
  flex: none;
  display: flex;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
}

.tab {
  padding: 8px 18px;
  border: none;
  background: none;
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.tab.active {
  background: var(--accent);
  color: var(--accent-ink);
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

.list,
.scores,
.songs {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
}

.text {
  flex: 1 1 220px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 0;
  border: none;
  background: none;
  color: var(--text);
  font: inherit;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.text:hover .name {
  text-decoration: underline;
}

.name {
  font-weight: 700;
}

.heading {
  margin: 6px 0 0;
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 400;
}

.scores {
  gap: 4px;
  max-width: 420px;
}

.scores li,
.songs li {
  display: flex;
  gap: 10px;
}

.place {
  flex: none;
  min-width: 1.8em;
  color: var(--muted);
  text-align: right;
}

.who {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.song {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow-wrap: anywhere;
}
</style>
