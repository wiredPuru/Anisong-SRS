<script setup lang="ts">
import type { MyDeckRef } from "~/composables/useMyDecks";
import type { AutoRevealMode, AutoRevealSetting } from "~/utils/listenReveal";

// Random start and Auto reveal for one version of a deck.
const props = defineProps<{ deck: MyDeckRef; deckName: string; randomStart: boolean; autoReveal: AutoRevealSetting }>();
const emit = defineEmits<{ changed: [Partial<MyDeckPlayback>] }>();

const MODES: { value: AutoRevealMode; label: string }[] = [
  { value: "off", label: "off" },
  { value: "info", label: "song details" },
  { value: "both", label: "details and picture" },
];

const saving = ref(false);
const error = ref<string | null>(null);
// Bumped after a failed save, so each field goes back to what is really stored.
const attempt = ref(0);

async function save(change: Partial<MyDeckPlayback>) {
  error.value = null;
  saving.value = true;
  try {
    await setMyDeckPlayback(props.deck, change);
    emit("changed", change);
  } catch (err) {
    attempt.value += 1;
    error.value = extractErrorMessage(err, "Failed to save that setting.");
  } finally {
    saving.value = false;
  }
}

function saveMode(value: string) {
  const mode = MODES.find((option) => option.value === value)?.value ?? "off";
  void save({ autoReveal: { ...props.autoReveal, mode } });
}

function saveSeconds(input: HTMLInputElement) {
  const seconds = input.value === "" ? props.autoReveal.seconds : clampRevealSeconds(Number(input.value));
  input.value = String(seconds);
  if (seconds !== props.autoReveal.seconds) void save({ autoReveal: { ...props.autoReveal, seconds } });
}
</script>

<template>
  <div :key="attempt" class="deck-playback">
    <label class="check">
      <input
        type="checkbox"
        :checked="randomStart"
        :disabled="saving"
        @change="save({ randomStart: ($event.target as HTMLInputElement).checked })"
        @keydown.stop
      />
      Start songs at a random point
    </label>
    <select
      :value="autoReveal.mode"
      :disabled="saving"
      :aria-label="`Auto reveal while studying ${deckName}`"
      title="What stays hidden until the timer runs out. With Typed Answers on, the timer submits your answer."
      @change="saveMode(($event.target as HTMLSelectElement).value)"
      @keydown.stop
    >
      <option v-for="option in MODES" :key="option.value" :value="option.value">Auto reveal: {{ option.label }}</option>
    </select>
    <label v-if="autoReveal.mode !== 'off'" class="seconds">
      Reveal after
      <input
        type="number"
        min="1"
        max="30"
        step="1"
        :value="autoReveal.seconds"
        :disabled="saving"
        @change="saveSeconds($event.target as HTMLInputElement)"
        @keydown.stop
      />
      seconds
    </label>
    <span v-if="error" class="deck-playback-error" role="alert">{{ error }}</span>
  </div>
</template>

<style scoped>
.deck-playback {
  display: grid;
  gap: 10px;
}

.check,
.seconds {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
}

.check {
  cursor: pointer;
}

select,
.seconds input {
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  color: var(--text);
  font: 600 13px/1.3 var(--font-sans);
}

select {
  width: 100%;
}

.seconds input {
  width: 64px;
}

.deck-playback-error {
  color: var(--fail);
  font-size: 12px;
}
</style>
