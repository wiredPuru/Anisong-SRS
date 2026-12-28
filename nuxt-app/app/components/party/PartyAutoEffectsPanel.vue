<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { AUTO_EFFECT_CHOICES, AUTO_LEVEL_ROWS, type AutoEffect, type AutoLevel } from "~/utils/partyOptions";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const { draft, update } = usePartyOptions(() => props.state, (command) => emit("command", command));
const auto = computed(() => draft.value.autoEffects);

function setLevel(level: AutoLevel, effect: string) {
  update({ autoEffects: { ...auto.value, levels: { ...auto.value.levels, [level]: effect as AutoEffect } } });
}
</script>

<template>
  <section class="auto-fx" aria-labelledby="auto-fx-title">
    <h2 id="auto-fx-title" class="auto-fx-title">Auto effects by difficulty</h2>
    <label class="auto-fx-check">
      <input type="checkbox" :checked="auto.enabled" @change="update({ autoEffects: { ...auto, enabled: ($event.target as HTMLInputElement).checked } })" />
      Give songs an effect by how popular the show is
    </label>
    <label v-for="row in AUTO_LEVEL_ROWS" :key="row.id" class="auto-fx-row" :class="{ off: !auto.enabled }">
      <span>{{ row.label }} <small>{{ row.hint }}</small></span>
      <select :value="auto.levels[row.id]" :disabled="!auto.enabled" @change="setLevel(row.id, ($event.target as HTMLSelectElement).value)">
        <option v-for="choice in AUTO_EFFECT_CHOICES" :key="choice.id" :value="choice.id">{{ choice.label }}</option>
      </select>
    </label>
    <p class="auto-fx-hint">Goes by AniList popularity and marks the songs still to come, shown in the queue. Anything you set yourself for a song wins.</p>
  </section>
</template>

<style scoped>
.auto-fx {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.auto-fx-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
}

.auto-fx-check,
.auto-fx-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
}

.auto-fx-row {
  flex-wrap: wrap;
  justify-content: space-between;
}

.auto-fx-row.off {
  opacity: 0.55;
}

.auto-fx-row small {
  margin-left: 4px;
  color: var(--muted);
  font-weight: 400;
}

.auto-fx-row select {
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font: inherit;
}

.auto-fx-hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}
</style>
