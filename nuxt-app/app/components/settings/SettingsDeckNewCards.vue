<script setup lang="ts">
interface DeckPace {
  id: number;
  name: string;
  cardCount: number;
  newCardsPerDay: number;
}

const emit = defineEmits<{ saved: [] }>();

const { data, error, refresh } = useFetch<DeckPace[]>("/api/decks/new-cards", { key: "deck-new-cards" });
const total = computed(() => (data.value ?? []).reduce((sum, entry) => sum + entry.newCardsPerDay, 0));

async function onSaved() {
  await refresh();
  emit("saved");
}
</script>

<template>
  <div class="deck-pace">
    <div class="deck-pace-head">
      <strong>New cards per day</strong>
      <span v-if="data" class="deck-pace-total">{{ total }} in total</span>
    </div>
    <p class="deck-pace-hint">
      Only decks with a number add new cards to Study. Everything else stays in your library until you want it.
      Cards you have already started keep coming back as usual.
    </p>
    <p v-if="error" class="deck-pace-error" role="alert">Could not load your decks.</p>
    <p v-else-if="data && data.length === 0" class="deck-pace-hint">
      You have no created decks yet. <NuxtLink to="/decks?type=created">Make one</NuxtLink> to start adding new cards.
    </p>
    <ul v-else-if="data" class="deck-pace-list">
      <li v-for="entry in data" :key="entry.id" class="deck-pace-row">
        <span class="deck-pace-name">
          {{ entry.name }}
          <small>{{ entry.cardCount }} {{ entry.cardCount === 1 ? "card" : "cards" }}</small>
        </span>
        <DeckNewCardsControl :deck-id="entry.id" :deck-name="entry.name" :per-day="entry.newCardsPerDay" @saved="onSaved" />
      </li>
    </ul>
  </div>
</template>

<style scoped>
.deck-pace {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border);
}

.deck-pace-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.deck-pace-total,
.deck-pace-hint {
  color: var(--muted);
  font-size: 13px;
}

.deck-pace-hint {
  margin: 0;
}

.deck-pace-error {
  margin: 0;
  color: var(--fail);
}

.deck-pace-list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  max-height: 360px;
  overflow-y: auto;
  list-style: none;
}

.deck-pace-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
  border-top: 1px solid var(--border);
}

.deck-pace-name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.deck-pace-name small {
  display: block;
  color: var(--muted);
}

.deck-pace-row > :last-child {
  flex: none;
}
</style>
