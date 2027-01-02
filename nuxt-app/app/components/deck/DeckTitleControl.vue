<script setup lang="ts">
// A created deck's name on its own page, with renaming and deleting beside it.
const props = defineProps<{ deckId: number; name: string }>();
const emit = defineEmits<{ renamed: [name: string]; deleted: [] }>();

const mode = ref<"view" | "rename" | "delete">("view");
const draft = ref("");
const busy = ref(false);
const error = ref<string | null>(null);
const inputRef = ref<HTMLInputElement | null>(null);

function show(next: "view" | "rename" | "delete") {
  mode.value = next;
  error.value = null;
  if (next !== "rename") return;
  draft.value = props.name;
  void nextTick(() => inputRef.value?.select());
}

watch(() => props.deckId, () => show("view"));

async function run(action: () => Promise<unknown>, failure: string): Promise<boolean> {
  busy.value = true;
  error.value = null;
  try {
    await action();
    return true;
  } catch (err) {
    error.value = extractErrorMessage(err, failure);
    return false;
  } finally {
    busy.value = false;
  }
}

async function rename() {
  const name = draft.value.trim();
  if (!name || busy.value) return;
  if (!(await run(() => $fetch("/api/decks", { method: "PATCH", body: { id: props.deckId, name } }), "Failed to rename deck."))) return;
  show("view");
  emit("renamed", name);
}

async function remove() {
  if (await run(() => $fetch("/api/decks", { method: "DELETE", body: { id: props.deckId } }), "Failed to delete deck.")) emit("deleted");
}
</script>

<template>
  <div class="deck-title">
    <form v-if="mode === 'rename'" class="row" @submit.prevent="rename">
      <input
        ref="inputRef"
        v-model="draft"
        type="text"
        class="name"
        aria-label="Deck name"
        :disabled="busy"
        @keydown.stop
        @keydown.esc="show('view')"
      />
      <button type="submit" class="btn save" :disabled="busy || !draft.trim()">{{ busy ? "Saving..." : "Save" }}</button>
      <button type="button" class="btn" :disabled="busy" @click="show('view')">Cancel</button>
    </form>
    <div v-else class="row">
      <h2>{{ name }}</h2>
      <template v-if="mode === 'view'">
        <button type="button" class="btn" @click="show('rename')">Rename</button>
        <button type="button" class="btn danger" @click="show('delete')">Delete deck</button>
      </template>
    </div>
    <div v-if="mode === 'delete'" class="row" role="alertdialog" :aria-label="`Delete ${name}?`">
      <p class="warning">
        Delete this deck? Its cards stay in your library, but it also leaves My decks, and progress on a schedule of its own is lost.
      </p>
      <button type="button" class="btn danger" :disabled="busy" @click="remove">{{ busy ? "Deleting..." : "Yes, delete it" }}</button>
      <button type="button" class="btn" :disabled="busy" @click="show('view')">Keep it</button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.deck-title {
  display: grid;
  flex: 1;
  gap: 8px;
  min-width: 0;
}

.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
}

h2 {
  margin: 0 6px 0 0;
  overflow-wrap: anywhere;
}

.name {
  flex: 1 1 200px;
  min-width: 0;
  max-width: 420px;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  color: var(--text);
  font: 700 16px var(--font-sans);
}

.btn {
  flex: none;
  padding: 6px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--muted);
  font: 700 13px var(--font-sans);
  cursor: pointer;
}

.save {
  border-color: var(--accent);
  color: var(--text);
}

.danger {
  border-color: var(--fail);
  color: var(--fail);
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.warning,
.error {
  margin: 0;
  font-size: 14px;
}

.error {
  color: var(--fail);
}
</style>
