<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { parsePointsInput, POINT_GROUPS, POINTS_MAX, pointValue, withPointValue } from "~/utils/partyMarks";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

function save(path: readonly string[], id: string, min: number, event: Event) {
  const input = event.target as HTMLInputElement;
  const current = pointValue(props.state.points, path, id);
  const value = parsePointsInput(input.value, min);
  if (value === null) input.value = String(current);
  else if (value !== current) emit("command", { type: "points", points: withPointValue(props.state.points, path, id, value) });
}
</script>

<template>
  <section class="points" aria-labelledby="points-title">
    <h2 id="points-title" class="points-title">Points</h2>
    <p class="points-hint">Saved for next time. A change counts from the next mark; points already given stay.</p>
    <div class="points-groups">
      <fieldset v-for="group in POINT_GROUPS" :key="group.title" class="points-group">
        <legend>{{ group.title }}</legend>
        <label v-for="row in group.rows" :key="row.id" class="points-row">
          <span>{{ row.label }}</span>
          <input
            type="number"
            inputmode="numeric"
            :min="row.min ?? 0"
            :max="POINTS_MAX"
            :value="pointValue(state.points, group.path, row.id)"
            @change="save(group.path, row.id, row.min ?? 0, $event)"
            @keydown.stop
          />
        </label>
        <p class="points-hint">{{ group.hint }}</p>
      </fieldset>
    </div>
  </section>
</template>

<style scoped>
.points {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.points-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
}

.points-hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.points-groups {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 14px;
}

.points-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  margin: 0;
  padding: 10px 14px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.points-group legend {
  padding: 0 6px;
  font-weight: 700;
}

.points-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 15px;
}

.points-row input {
  flex: none;
  width: 72px;
  padding: 6px 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font: inherit;
  text-align: right;
}
</style>
