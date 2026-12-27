<script setup lang="ts">
import type { PartyNumberGuess } from "~/composables/usePartyPlayer";
import { numberScoringLine, type NumberPoints } from "~/utils/partyMarks";

const props = defineProps<{ guess: PartyNumberGuess; scoring: NumberPoints | null; picked: number | null; save: (value: number) => Promise<boolean> }>();

const SAVE_DELAY_MS = 300;
const RETRY_MS = 1500;

const value = ref<number | "">(props.picked ?? props.guess.start);
/** The number the host counts; null until the player locks in. */
const lockedIn = ref(props.picked);
const failed = ref(false);
const valid = computed(() => Number.isInteger(value.value) && Number(value.value) >= props.guess.min && Number(value.value) <= props.guess.max);
let timer: ReturnType<typeof setTimeout> | null = null;
let sending = false;
let gone = false;

function step(by: number) {
  const from = value.value === "" ? props.guess.start : value.value;
  value.value = Math.min(props.guess.max, Math.max(props.guess.min, from + by));
}

function schedule(delay: number) {
  if (timer) clearTimeout(timer);
  timer = gone ? null : setTimeout(() => void send(), delay);
}

// One request at a time, so an older number never lands after a newer one.
async function send() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!valid.value || sending) return;
  sending = true;
  const sent = Number(value.value);
  const saved = await props.save(sent);
  sending = false;
  failed.value = !saved;
  if (saved) lockedIn.value = sent;
  if (!saved) schedule(RETRY_MS);
  else if (value.value !== sent) schedule(0);
}

// Once locked in, a change of mind needs no second press.
watch(value, () => {
  if (lockedIn.value !== null) schedule(SAVE_DELAY_MS);
});

onBeforeUnmount(() => {
  gone = true;
  if (timer) clearTimeout(timer);
});
</script>

<template>
  <form class="number-answer" @submit.prevent="send">
    <div class="number-row">
      <button type="button" class="number-step" aria-label="One less" @click="step(-1)">−</button>
      <input
        v-model.number="value"
        class="number-input"
        type="number"
        inputmode="numeric"
        :min="guess.min"
        :max="guess.max"
       
        aria-labelledby="choice-question"
        @focus="($event.target as HTMLInputElement).select()"
      />
      <button type="button" class="number-step" aria-label="One more" @click="step(1)">+</button>
    </div>
    <input
      class="number-slider"
      type="range"
      :min="guess.min"
      :max="guess.max"
      :value="value === '' ? guess.start : value"
     
      aria-label="Slide to your answer"
      @input="value = Number(($event.target as HTMLInputElement).value)"
    />
    <div class="number-ends" aria-hidden="true"><span>{{ guess.min }}</span><span>{{ guess.max }}</span></div>
    <p class="number-hint">{{ valid ? (scoring ? numberScoringLine(scoring) : "") : `Enter a number from ${guess.min} to ${guess.max}.` }}</p>
    <button v-if="lockedIn === null" type="submit" class="number-submit" :disabled="!valid">Lock in {{ valid ? value : "" }}</button>
    <p v-else class="number-locked" role="status">✓ Locked in: {{ lockedIn }}</p>
    <p v-if="failed" class="number-hint" role="status">Couldn't save yet. Trying again...</p>
    <p v-else-if="lockedIn !== null" class="number-hint">You can still change it until the reveal.</p>
  </form>
</template>

<style scoped>
.number-answer {
  display: grid;
  gap: 10px;
}

.number-row {
  display: grid;
  grid-template-columns: 60px minmax(0, 1fr) 60px;
  gap: 10px;
}

.number-step,
.number-input,
.number-submit {
  min-height: 60px;
  border: 3px solid var(--outline);
  border-radius: var(--radius);
  font-family: var(--font-display);
  touch-action: manipulation;
}

.number-step {
  background: var(--surface-raised);
  color: var(--text);
  font-size: 28px;
  cursor: pointer;
}

.number-input {
  width: 100%;
  background: var(--surface-sunken);
  color: var(--text);
  font-size: 34px;
  text-align: center;
  appearance: textfield;
}

.number-input::-webkit-inner-spin-button {
  appearance: none;
}

.number-slider {
  width: 100%;
  height: 36px;
  margin: 0;
  accent-color: var(--accent);
}

.number-ends {
  display: flex;
  justify-content: space-between;
  margin-top: -8px;
  color: var(--muted);
  font-size: 13px;
}

.number-hint {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
  text-align: center;
}

.number-locked {
  margin: 0;
  color: var(--pass);
  font-family: var(--font-display);
  font-size: 20px;
  text-align: center;
}

.number-submit {
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 20px;
  cursor: pointer;
}

.number-submit:disabled {
  opacity: 0.55;
  cursor: default;
}
</style>
