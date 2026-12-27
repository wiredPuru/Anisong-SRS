<script setup lang="ts">
import type { ChoiceStyle } from "~/utils/partyLayout";

defineProps<{ question: string; options: string[]; variant?: ChoiceStyle }>();

const LETTERS = ["A", "B", "C", "D", "E", "F"];
</script>

<template>
  <section class="question" :class="`is-${variant ?? 'grid'}`">
    <h2 class="question-text">{{ question }}</h2>
    <p v-if="!options.length" class="on-device">Answer on your device!</p>
    <ol v-else class="choices">
      <li v-for="(option, index) in options" :key="option" class="choice">
        <span class="choice-letter">{{ LETTERS[index] }}</span>
        <span class="choice-title">{{ option }}</span>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.question {
  width: min(101.9vh, calc(100vw - 32px));
  display: grid;
  justify-items: center;
  gap: clamp(8px, 1.4vw, 1.85vh);
}

.question.is-list {
  width: min(66.7vh, calc(100vw - 32px));
}

.question.is-row {
  width: min(157.4vh, calc(100vw - 32px));
}

.question-text {
  margin: 0;
  padding: 0.25em 1em;
  border: 2px solid var(--outline);
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-ink);
  font-family: var(--font-display);
  font-size: clamp(16px, 2.2vw, 3.33vh);
  font-weight: 400;
  text-align: center;
}

.on-device {
  margin: 0;
  padding: 0.6em 1.4em;
  border: 2px solid var(--outline);
  border-radius: var(--radius);
  background: var(--glass-surface-panel);
  backdrop-filter: var(--glass-blur);
  box-shadow: var(--shadow-soft);
  font-size: clamp(18px, 2.8vw, 4.2vh);
  font-weight: 700;
  text-align: center;
}

.choices {
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: clamp(8px, 1.4vw, 1.85vh);
}

.is-list .choices {
  grid-template-columns: minmax(0, 1fr);
}

.is-row .choices {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.is-row .choice {
  flex-direction: column;
  text-align: center;
  font-size: clamp(14px, 1.7vw, 2.78vh);
}

.choice {
  display: flex;
  align-items: center;
  gap: clamp(10px, 1.2vw, 1.67vh);
  padding: clamp(10px, 1.4vw, 2.04vh);
  border: 2px solid var(--outline);
  border-radius: var(--radius);
  background: var(--glass-surface-panel);
  backdrop-filter: var(--glass-blur);
  box-shadow: var(--shadow-soft);
  font-size: clamp(16px, 2.2vw, 3.33vh);
  font-weight: 700;
  animation: choice-in 260ms ease-out backwards;
}

.choice:nth-child(2) {
  animation-delay: 60ms;
}

.choice:nth-child(3) {
  animation-delay: 120ms;
}

.choice:nth-child(4) {
  animation-delay: 180ms;
}

.choice-letter {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 1.8em;
  height: 1.8em;
  border-radius: 50%;
  background: var(--accent);
  color: var(--accent-ink);
}

.choice-title {
  min-width: 0;
  overflow-wrap: anywhere;
}

@keyframes choice-in {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .choice {
    animation: none;
  }
}
</style>
