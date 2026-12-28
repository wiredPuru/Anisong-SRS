<script setup lang="ts">
/** Fills every missing artist AnisongDB knows. Stays after the song at hand is filled, to say how it went. */
const props = defineProps<{ offer: boolean }>();

const missing = ref(0);
const busy = ref(false);
const note = ref<string | null>(null);

onMounted(async () => {
  if (!props.offer) return;
  const reply = await $fetch<{ missing: number }>("/api/party/host/artist-fill-all").catch(() => null);
  missing.value = reply?.missing ?? 0;
});

async function fill() {
  busy.value = true;
  note.value = null;
  try {
    const { filled, left } = await $fetch<{ filled: number; left: number }>("/api/party/host/artist-fill-all", { method: "POST" });
    missing.value = 0;
    note.value = `Filled in ${filled}.${left ? ` ${left} had no exact match; use Find the artist when one comes up.` : ""}`;
  } catch (err) {
    note.value = (err as { data?: { statusMessage?: string } }).data?.statusMessage ?? "That didn't work. Try again.";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div v-if="note || busy || (offer && missing > 1)" class="fill-all">
    <button v-if="missing > 1" type="button" class="btn" :disabled="busy" @click="fill">
      {{ busy ? "Filling in..." : `Fill all ${missing} from AnisongDB` }}
    </button>
    <p v-if="note" role="status">{{ note }}</p>
  </div>
</template>

<style scoped>
.fill-all {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  color: var(--muted);
  font-size: 14px;
}

.fill-all p {
  margin: 0;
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
