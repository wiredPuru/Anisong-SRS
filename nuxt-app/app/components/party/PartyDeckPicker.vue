<script setup lang="ts">
import type { PartyNewGameDeck as DeckOption } from "~/composables/usePartyNewGame";

interface DeckListItem {
  id: number;
  name?: string;
  titleEnglish?: string;
  cardCount: number;
}

const selected = defineModel<DeckOption | null>({ required: true });

const DEBOUNCE_MS = 300;
const deckQuery = ref(selected.value?.label ?? "");
const decks = ref<DeckOption[]>([]);
const decksLoading = ref(false);
const deckListOpen = ref(false);

let deckTimer: ReturnType<typeof setTimeout> | null = null;
let deckRequest = 0;
async function fetchDecks() {
  const request = ++deckRequest;
  decksLoading.value = true;
  try {
    const result = await $fetch<{ decks: DeckListItem[] }>("/api/party/host/decks", {
      query: { type: "created", q: deckQuery.value.trim() || undefined },
    });
    if (request !== deckRequest) return;
    decks.value = result.decks.map((deck) => ({
      id: deck.id,
      label: deck.name ?? deck.titleEnglish ?? `#${deck.id}`,
      cardCount: deck.cardCount,
    }));
  } catch {
    if (request === deckRequest) decks.value = [];
  } finally {
    if (request === deckRequest) decksLoading.value = false;
  }
}

watch(deckQuery, (text) => {
  if (selected.value && text !== selected.value.label) selected.value = null;
  if (deckTimer) clearTimeout(deckTimer);
  deckTimer = setTimeout(fetchDecks, DEBOUNCE_MS);
});

function pickDeck(deck: DeckOption) {
  selected.value = deck;
  deckQuery.value = deck.label;
  deckListOpen.value = false;
}

// A click on an option lands before the input's blur closes the list.
function closeDeckListSoon() {
  setTimeout(() => {
    deckListOpen.value = false;
  }, 150);
}

// A saved setup can change the deck from outside; typing over its name must not be undone.
watch(selected, (deck, before) => {
  if (deck) deckQuery.value = deck.label;
  else if (deckQuery.value === before?.label) deckQuery.value = "";
});
</script>

<template>
  <div class="deck-picker">
    <input
      v-model="deckQuery"
      type="search"
      class="deck-search"
      placeholder="Pick or search a manual deck"
      autocomplete="off"
      aria-label="Manual deck"
      @focus="deckListOpen = true; fetchDecks()"
      @input="deckListOpen = true"
      @blur="closeDeckListSoon"
      @keydown.stop
    />
    <ul v-if="deckListOpen" class="deck-list deck-dropdown" :aria-busy="decksLoading" role="listbox">
      <li v-for="deck in decks" :key="deck.id" role="option" :aria-selected="selected?.id === deck.id">
        <button type="button" class="deck-option" :class="{ selected: selected?.id === deck.id }" @mousedown.prevent="pickDeck(deck)">
          <span class="deck-label">{{ deck.label }}</span>
          <span class="deck-count">{{ deck.cardCount }}</span>
        </button>
      </li>
      <li v-if="!decks.length && !decksLoading" class="deck-empty">No manual deck matches.</li>
    </ul>
  </div>
</template>

<style scoped>
.deck-picker {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.deck-search {
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 16px;
}

.deck-list {
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.deck-dropdown {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  z-index: 5;
  margin-top: 4px;
  background: var(--surface-raised);
  box-shadow: var(--shadow-soft);
}

.deck-option {
  width: 100%;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border: none;
  border-bottom: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 15px;
  text-align: left;
  cursor: pointer;
}

.deck-option.selected {
  background: var(--surface-raised);
  color: var(--accent);
  font-weight: 700;
}

.deck-count {
  color: var(--muted);
}

.deck-empty {
  padding: 10px 14px;
  color: var(--muted);
}
</style>
