<script setup lang="ts">
const props = defineProps<{ open: boolean; hasGame: boolean; /** A set list to open straight away. */ startWith: number | null }>();
const emit = defineEmits<{ close: []; youtube: [] }>();

interface SetListRow {
  id: number;
  name: string;
  songCount: number;
}
type When = "now" | "next" | "end";

const BASE = "/api/party/host/set-lists";
const rows = ref<SetListRow[]>([]);
const loaded = ref(false);
const editing = ref<number | null>(null);
const newName = ref("");
const busy = ref(false);
const note = ref<string | null>(null);
const error = ref<string | null>(null);
/** The row asking to be sure, and about what. */
const confirming = ref<{ id: number; what: "play" | "delete" } | null>(null);

async function refresh() {
  try {
    rows.value = (await $fetch<{ setLists: SetListRow[] }>(BASE)).setLists;
    loaded.value = true;
  } catch (err) {
    error.value = extractErrorMessage(err, "Couldn't load your set lists.");
  }
}

watch(() => props.open, (open) => {
  if (!open) return;
  note.value = error.value = confirming.value = null;
  if (props.startWith !== null) editing.value = props.startWith;
  void refresh();
});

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

const create = () =>
  act(async () => {
    const { id } = await $fetch<{ id: number }>(BASE, { method: "POST", body: { name: newName.value } });
    newName.value = "";
    editing.value = id;
  });

const remove = (row: SetListRow) =>
  act(async () => {
    await $fetch(BASE, { method: "DELETE", body: { id: row.id } });
    await refresh();
  });

const queue = (row: SetListRow, when: When) =>
  act(async () => {
    const { loaded: count, moved, skipped } = await $fetch<{ loaded: number; moved: number; skipped: number }>(`${BASE}/queue`, { method: "POST", body: { id: row.id, when } });
    const left = skipped ? ` ${skipped} had no clip that can play.` : "";
    if (when === "now" && !skipped) return emit("close");
    note.value = when === "now" ? `Playing "${row.name}".${left}` : `${count + moved} song${count + moved === 1 ? "" : "s"} from "${row.name}" ${when === "next" ? "play next" : "are at the end of the queue"}.${left}`;
  });

function play(row: SetListRow) {
  if (props.hasGame) confirming.value = { id: row.id, what: "play" };
  else void queue(row, "now");
}

function back() {
  editing.value = null;
  void refresh();
}

const asks = (row: SetListRow, what: "play" | "delete") => confirming.value?.id === row.id && confirming.value.what === what;
</script>

<template>
  <PartyHostDialog :open="open" title="Set lists" wide @close="emit('close')">
    <template v-if="editing !== null">
      <button type="button" class="btn back" @click="back">&#8592; All set lists</button>
      <PartySetListEditor :key="editing" :set-list-id="editing" @gone="back" />
    </template>
    <template v-else>
      <p class="hint">Fixed playlists that play in the order you give them. Making or playing one never changes your study cards.</p>
      <form class="new-row" @submit.prevent="create">
        <input v-model="newName" class="field" type="text" maxlength="60" autocomplete="off" placeholder="Name a new set list" aria-label="Name a new set list" />
        <button type="submit" class="btn primary" :disabled="busy || !newName.trim()">Create</button>
        <button type="button" class="btn" @click="emit('youtube')">Make one from a YouTube video</button>
      </form>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="note" class="hint" role="status">{{ note }}</p>

      <ul v-if="rows.length" class="list">
        <li v-for="row in rows" :key="row.id" class="item">
          <span class="text">
            <span class="name">{{ row.name }}</span>
            <span class="hint">{{ row.songCount }} song{{ row.songCount === 1 ? "" : "s" }}</span>
          </span>
          <span v-if="asks(row, 'play')" class="actions">
            <span class="hint">This replaces the songs in the queue. Scores stay.</span>
            <button type="button" class="btn primary" :disabled="busy" @click="queue(row, 'now')">Replace and play</button>
            <button type="button" class="btn" @click="confirming = null">Cancel</button>
          </span>
          <span v-else-if="asks(row, 'delete')" class="actions">
            <span class="hint">Delete this set list?</span>
            <button type="button" class="btn danger" :disabled="busy" @click="remove(row)">Delete</button>
            <button type="button" class="btn" @click="confirming = null">Keep</button>
          </span>
          <span v-else class="actions">
            <button type="button" class="btn primary" :disabled="busy || !row.songCount" @click="play(row)">Play</button>
            <button v-if="hasGame" type="button" class="btn" :disabled="busy || !row.songCount" @click="queue(row, 'next')">Play next</button>
            <button v-if="hasGame" type="button" class="btn" :disabled="busy || !row.songCount" @click="queue(row, 'end')">Add to end</button>
            <button type="button" class="btn" @click="editing = row.id">Edit</button>
            <button type="button" class="btn" :aria-label="`Delete ${row.name}`" @click="confirming = { id: row.id, what: 'delete' }">Delete</button>
          </span>
        </li>
      </ul>
      <p v-else-if="loaded" class="hint">No set lists yet.</p>
    </template>
  </PartyHostDialog>
</template>

<style scoped>
.new-row,
.actions {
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

.back {
  align-self: flex-start;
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

.list {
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
  flex: 1 1 180px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow-wrap: anywhere;
}

.name {
  font-weight: 700;
}
</style>
