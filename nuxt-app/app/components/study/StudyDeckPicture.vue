<script setup lang="ts">
import type { MyDeckRef } from "~/composables/useMyDecks";
import { AUDIO_FIRST_STYLE_OPTIONS, type AudioFirstStyle } from "~/utils/audioFirst";

// How one version of a deck hides the picture. Nothing is written to its cards.
const props = defineProps<{ deck: MyDeckRef; deckName: string; modelValue: AudioFirstStyle | null }>();
const emit = defineEmits<{ changed: [AudioFirstStyle | null] }>();

const saving = ref(false);
const error = ref<string | null>(null);

const hint = computed(() =>
  criterionCategories(props.deck.criterion).includes("title")
    ? "Hides the picture on songs that ask for the anime, until the answer is shown"
    : "Hides the picture until the answer is shown",
);

async function choose(select: HTMLSelectElement) {
  const style = AUDIO_FIRST_STYLE_OPTIONS.find((option) => option.value === select.value)?.value ?? null;
  error.value = null;
  saving.value = true;
  try {
    await setMyDeckPicture(props.deck, style);
    emit("changed", style);
  } catch (err) {
    select.value = props.modelValue ?? "";
    error.value = extractErrorMessage(err, "Failed to save the picture setting.");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <span class="deck-picture">
    <select
      :value="modelValue ?? ''"
      :disabled="saving"
      :title="hint"
      :aria-label="`Picture while studying ${deckName}`"
      @change="choose($event.target as HTMLSelectElement)"
      @keydown.stop
    >
      <option value="">Picture: shown</option>
      <option v-for="option in AUDIO_FIRST_STYLE_OPTIONS" :key="option.value" :value="option.value">
        Picture: {{ option.value === "blind" ? "hidden" : option.label.toLowerCase() }}
      </option>
    </select>
    <span v-if="error" class="deck-picture-error" role="alert">{{ error }}</span>
  </span>
</template>

<style scoped>
.deck-picture {
  display: grid;
  gap: 4px;
}

select {
  width: 100%;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  color: var(--text);
  font: 600 13px/1.3 var(--font-sans);
}

.deck-picture-error {
  color: var(--fail);
  font-size: 12px;
}
</style>
