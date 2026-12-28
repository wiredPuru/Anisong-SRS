<script setup lang="ts">
/** Finds a library song's missing artist. Shown only while it has none, so saving one takes this away. */
const props = defineProps<{ cardId: number }>();

interface Find {
  artist: string;
  from: "anisongdb" | "list" | "memory";
}

const busy = ref(false);
const suggestion = ref<Find | null>(null);
const note = ref<string | null>(null);

function explain(err: unknown): string {
  const data = (err as { data?: { message?: string; statusMessage?: string } }).data;
  return data?.message || data?.statusMessage || "That didn't work. Try again.";
}

async function run(action: () => Promise<void>) {
  busy.value = true;
  note.value = null;
  try {
    await action();
  } catch (err) {
    note.value = explain(err);
  } finally {
    busy.value = false;
  }
}

const look = () =>
  run(async () => {
    const reply = await $fetch<{ found: Find | null; saved: boolean }>("/api/party/host/artist-fill", { method: "POST", body: { cardId: props.cardId } });
    if (reply.saved) return;
    suggestion.value = reply.found;
    if (!reply.found) note.value = "Neither AnisongDB nor Claude knows this one.";
  });

const accept = () =>
  run(async () => {
    await $fetch("/api/party/host/card-edit", { method: "POST", body: { cardId: props.cardId, artistName: suggestion.value!.artist } });
  });
</script>

<template>
  <div class="artist-fill" aria-live="polite">
    <template v-if="suggestion">
      <p>
        Claude says <strong>{{ suggestion.artist }}</strong>
        <span class="hint">{{ suggestion.from === "list" ? "(the closest song AnisongDB lists)" : "(from memory, so check it)" }}</span>
      </p>
      <div class="actions">
        <button type="button" class="btn" :disabled="busy" @click="accept">{{ busy ? "Saving..." : "Use it" }}</button>
        <button type="button" class="btn" :disabled="busy" @click="suggestion = null">No</button>
      </div>
    </template>
    <button v-else type="button" class="btn" :disabled="busy" @click="look">{{ busy ? "Looking..." : "Find the artist" }}</button>
    <p v-if="note" class="hint" role="status">{{ note }}</p>
  </div>
</template>

<style scoped>
.artist-fill {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  font-size: 14px;
}

.artist-fill p {
  margin: 0;
}

.hint {
  color: var(--muted);
}

.actions {
  display: flex;
  gap: 6px;
}

.btn {
  padding: 5px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-raised);
  color: var(--text);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.btn:disabled {
  opacity: 0.6;
  cursor: default;
}
</style>
