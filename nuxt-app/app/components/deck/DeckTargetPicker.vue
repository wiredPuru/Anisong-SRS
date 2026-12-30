<script setup lang="ts">
import type { DeckTarget } from "~/utils/deckTarget";

const target = defineModel<DeckTarget>({ required: true });
withDefaults(defineProps<{ disabled?: boolean; label?: string }>(), { label: "Also add the cards to a deck" });

interface DeckOption {
  id: number;
  name: string;
}

const NEW_DECK = "new";
const NO_DECK = "none";

const decks = ref<DeckOption[]>([]);
const loadError = ref<string | null>(null);

const isListed = (deckId: number) => decks.value.some((deck) => deck.id === deckId);
const pickedId = () => (target.value.mode === "existing" ? target.value.deckId : null);

async function loadDecks() {
  const picked = pickedId();
  try {
    const all: DeckOption[] = [];
    for (let page = 1, totalPages = 1; page <= totalPages; page++) {
      const reply = await $fetch<{ decks: DeckOption[]; totalPages: number }>("/api/decks", { query: { type: "created", page } });
      all.push(...reply.decks);
      totalPages = reply.totalPages;
    }
    decks.value = all;
    loadError.value = null;
  } catch (err) {
    loadError.value = extractErrorMessage(err, "Could not load your decks.");
    return;
  }
  // A remembered deck can have been deleted since.
  if (picked !== null && picked === pickedId() && !isListed(picked)) target.value = { mode: "none" };
}

onMounted(loadDecks);

// A deck made by this picker is not in the fetched list yet.
watch(target, (value) => {
  if (value.mode === "existing" && !isListed(value.deckId)) void loadDecks();
});

const selected = computed(() => {
  if (target.value.mode === "existing") return String(target.value.deckId);
  return target.value.mode === "new" ? NEW_DECK : NO_DECK;
});

function onSelect(value: string) {
  if (value === NO_DECK) target.value = { mode: "none" };
  else if (value === NEW_DECK) target.value = { mode: "new", name: "" };
  else target.value = { mode: "existing", deckId: Number(value) };
}
</script>

<template>
  <div class="deck-target">
    <label class="deck-target-label">
      <span>{{ label }}</span>
      <select :value="selected" :disabled="disabled" aria-label="Deck to add the cards to" @change="onSelect(($event.target as HTMLSelectElement).value)">
        <option :value="NO_DECK">No deck</option>
        <option v-for="deck in decks" :key="deck.id" :value="String(deck.id)">{{ deck.name }}</option>
        <option :value="NEW_DECK">New deck...</option>
      </select>
    </label>
    <input
      v-if="target.mode === 'new'"
      type="text"
      class="deck-target-name"
      placeholder="New deck name"
      aria-label="New deck name"
      :disabled="disabled"
      :value="target.name"
      @input="target = { mode: 'new', name: ($event.target as HTMLInputElement).value }"
    >
    <p v-if="loadError" class="deck-target-error">{{ loadError }}</p>
  </div>
</template>

<style scoped>
.deck-target {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.deck-target-label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
}

select,
.deck-target-name {
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
}

.deck-target-error {
  margin: 0;
  color: var(--fail);
  font-size: 13px;
}
</style>
