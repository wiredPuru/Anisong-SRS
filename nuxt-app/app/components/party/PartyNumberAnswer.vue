<script setup lang="ts">
import type { PartyNumberGuess } from "~/composables/usePartyPlayer";

const props = defineProps<{ guess: PartyNumberGuess; picked: number | null; disabled: boolean }>();
const emit = defineEmits<{ submit: [value: number] }>();

const value = ref<number | "">(props.picked ?? props.guess.start);
const locked = computed(() => props.disabled || props.picked !== null);
const valid = computed(() => Number.isInteger(value.value) && Number(value.value) >= props.guess.min && Number(value.value) <= props.guess.max);

function step(by: number) {
  const from = value.value === "" ? props.guess.start : value.value;
  value.value = Math.min(props.guess.max, Math.max(props.guess.min, from + by));
}

function submit() {
  if (valid.value && !locked.value) emit("submit", Number(value.value));
}
</script>

<template>
  <form class="number-answer" @submit.prevent="submit">
    <div class="number-row">
      <button type="button" class="number-step" aria-label="One less" :disabled="locked" @click="step(-1)">−</button>
      <input
        v-model.number="value"
        class="number-input"
        type="number"
        inputmode="numeric"
        :min="guess.min"
        :max="guess.max"
        :disabled="locked"
        aria-labelledby="choice-question"
        @focus="($event.target as HTMLInputElement).select()"
      />
      <button type="button" class="number-step" aria-label="One more" :disabled="locked" @click="step(1)">+</button>
    </div>
    <input
      class="number-slider"
      type="range"
      :min="guess.min"
      :max="guess.max"
      :value="value === '' ? guess.start : value"
      :disabled="locked"
      aria-label="Slide to your answer"
      @input="value = Number(($event.target as HTMLInputElement).value)"
    />
    <div class="number-ends" aria-hidden="true"><span>{{ guess.min }}</span><span>{{ guess.max }}</span></div>
    <p class="number-hint">{{ valid ? `Up to ${guess.within} off still counts.` : `Enter a number from ${guess.min} to ${guess.max}.` }}</p>
    <button v-if="picked === null" type="submit" class="number-submit" :disabled="locked || !valid">Lock in {{ valid ? value : "" }}</button>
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

.number-submit {
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 20px;
  cursor: pointer;
}

.number-step:disabled,
.number-submit:disabled {
  opacity: 0.55;
  cursor: default;
}
</style>
