<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { ANSWER_CATEGORIES, CHOICE_POINT_LABELS, parsePointsInput, POINTS_MAX, type PartyPoints } from "~/utils/partyMarks";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const GROUPS = [
  { key: "answers", title: "Answers", hint: "For typed answers, the scoreboard toggles, and a correct buzz (which counts as the anime). Set one to 0 to leave it out.", rows: ANSWER_CATEGORIES },
  { key: "choices", title: "Multiple choice", hint: "For a right answer, by what the question asks.", rows: CHOICE_POINT_LABELS },
] as const;

function valueOf(group: keyof PartyPoints, id: string): number {
  return (props.state.points[group] as Record<string, number>)[id]!;
}

function save(group: keyof PartyPoints, id: string, event: Event) {
  const input = event.target as HTMLInputElement;
  const value = parsePointsInput(input.value);
  if (value === null) {
    input.value = String(valueOf(group, id));
    return;
  }
  if (value === valueOf(group, id)) return;
  emit("command", { type: "points", points: { ...props.state.points, [group]: { ...props.state.points[group], [id]: value } } });
}
</script>

<template>
  <section class="points" aria-labelledby="points-title">
    <h2 id="points-title" class="points-title">Points</h2>
    <p class="points-hint">Saved for next time. A change counts from the next mark; points already given stay.</p>
    <div class="points-groups">
      <fieldset v-for="group in GROUPS" :key="group.key" class="points-group">
        <legend>{{ group.title }}</legend>
        <label v-for="row in group.rows" :key="row.id" class="points-row">
          <span>{{ row.label }}</span>
          <input
            type="number"
            inputmode="numeric"
            min="0"
            :max="POINTS_MAX"
            :value="valueOf(group.key, row.id)"
            @change="save(group.key, row.id, $event)"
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
