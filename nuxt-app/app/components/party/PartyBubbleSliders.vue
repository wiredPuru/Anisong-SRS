<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { BUBBLE_SLIDERS, DEFAULT_BUBBLES } from "~/utils/partyOptions";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const { draft, update } = usePartyOptions(() => props.state, (command) => emit("command", command));
/** With random bubbles the sliders show what this song got. */
const random = computed(() => props.state.effects.random === true || draft.value.randomBubbles);
const look = computed(() => (random.value ? props.state.bubbles : draft.value.bubbles));
const changed = computed(() => BUBBLE_SLIDERS.some(({ id }) => draft.value.bubbles[id] !== DEFAULT_BUBBLES[id]));
</script>

<template>
  <div class="bubble-sliders" role="group" aria-label="Bubbles">
    <label class="bubble-random">
      <input
        type="checkbox"
        :checked="random"
        :disabled="state.effects.random === true"
        @change="update({ randomBubbles: ($event.target as HTMLInputElement).checked })"
      />
      Random look for every song
    </label>
    <label v-for="row in BUBBLE_SLIDERS" :key="row.id" class="bubble-row">
      <span>{{ row.label }}</span>
      <input
        type="range"
        :min="row.min"
        :max="row.max"
        step="5"
        :value="look[row.id]"
        :disabled="random"
        @input="update({ bubbles: { ...draft.bubbles, [row.id]: Number(($event.target as HTMLInputElement).value) } })"
      />
      <span class="bubble-value">{{ look[row.id] }}%</span>
    </label>
    <button v-if="changed && !random" type="button" class="bubble-reset" @click="update({ bubbles: { ...DEFAULT_BUBBLES } })">Usual bubbles</button>
  </div>
</template>

<style scoped>
.bubble-sliders {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.bubble-row {
  display: grid;
  grid-template-columns: 6.5em minmax(0, 1fr) 3.5em;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  font-weight: 700;
}

.bubble-random {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
}

.bubble-value {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.bubble-reset {
  align-self: flex-start;
  padding: 4px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface);
  color: var(--text);
  font: 700 13px var(--font-sans);
  cursor: pointer;
}
</style>
