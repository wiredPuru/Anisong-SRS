<script setup lang="ts">
const emit = defineEmits<{ saved: [] }>();

const { data, error, refresh } = useMyDecks();
const total = computed(() => (data.value?.decks ?? []).reduce((sum, entry) => sum + entry.newCardsPerDay, 0));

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
      Only the decks in My decks come up in Study. Each adds this many never-studied cards a day.
      Cards you have already started keep coming back as usual.
    </p>
    <p v-if="error" class="deck-pace-error" role="alert">Could not load your decks.</p>
    <p v-else-if="data && data.decks.length === 0" class="deck-pace-hint">
      My decks is empty. <NuxtLink to="/study">Add a deck</NuxtLink> to start studying.
    </p>
    <ul v-else-if="data" class="deck-pace-list">
      <li v-for="entry in data.decks" :key="`${entry.type}:${entry.id}:${entry.criterion}`" class="deck-pace-row">
        <span class="deck-pace-name">
          {{ entry.label }}
          <small>{{ entry.cardCount }} {{ entry.cardCount === 1 ? "card" : "cards" }} &middot; {{ describeCriterion(entry.criterion).chip }}</small>
        </span>
        <DeckNewCardsControl :deck="entry" :deck-name="entry.label" :per-day="entry.newCardsPerDay" @saved="onSaved" />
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
