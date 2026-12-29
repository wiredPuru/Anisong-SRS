<script setup lang="ts">
import type { MyDeckRef } from "~/composables/useMyDecks";

const MAX_NEW_CARDS_PER_DAY = 999;

const props = defineProps<{ deck: MyDeckRef; deckName: string; perDay: number }>();
const emit = defineEmits<{ saved: [perDay: number] }>();

const draft = ref<number | string>(props.perDay);
const isSaving = ref(false);
const error = ref<string | null>(null);

watch(
  () => [props.deck.type, props.deck.id, props.deck.criterion, props.perDay],
  () => {
    draft.value = props.perDay;
    error.value = null;
  },
);

async function save() {
  const next = Number(draft.value);
  if (draft.value === "" || !Number.isInteger(next) || next < 0 || next > MAX_NEW_CARDS_PER_DAY) {
    error.value = `Enter a whole number from 0 to ${MAX_NEW_CARDS_PER_DAY}.`;
    return;
  }
  error.value = null;
  if (next === props.perDay) return;
  isSaving.value = true;
  try {
    await $fetch("/api/my-decks", { method: "PATCH", body: { type: props.deck.type, id: props.deck.id, criterion: props.deck.criterion, newCardsPerDay: next } });
    emit("saved", next);
  } catch (err) {
    error.value = extractErrorMessage(err, "Failed to save new cards per day.");
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <span class="deck-new-cards">
    <input
      v-model="draft"
      type="number"
      min="0"
      :max="MAX_NEW_CARDS_PER_DAY"
      step="1"
      class="deck-new-cards-input"
      :aria-label="`New cards per day from ${deckName}`"
      :disabled="isSaving"
      @change="save"
      @keydown.stop
    />
    <span class="deck-new-cards-unit">new a day</span>
    <span v-if="error" class="deck-new-cards-error" role="alert">{{ error }}</span>
  </span>
</template>

<style scoped>
.deck-new-cards {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}

.deck-new-cards-input {
  width: 72px;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
}

.deck-new-cards-unit {
  color: var(--muted);
  font-size: 13px;
}

.deck-new-cards-error {
  flex-basis: 100%;
  color: var(--fail);
  font-size: 13px;
}
</style>
