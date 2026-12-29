<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { CHOICE_CATEGORIES, choicesOpen, choiceStatus, choiceUnavailable, type ChoiceCategory } from "~/utils/partyChoiceCategories";

const props = defineProps<{ state: PartyHostState | null }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const open = computed(() => props.state !== null && choicesOpen(props.state));
const guessing = computed(() => props.state?.phase === "guessing" && props.state.index >= 0);
const current = computed(() => (open.value ? props.state!.choiceCategory : ""));
const status = computed(() => (props.state && guessing.value ? choiceStatus(props.state) : null));
const items = computed(() =>
  CHOICE_CATEGORIES.map((category) => ({ ...category, reason: props.state ? choiceUnavailable(props.state, category.id) : null })),
);

function onChange(event: Event) {
  const select = event.target as HTMLSelectElement;
  const category = select.value as ChoiceCategory | "";
  // The game's own state decides what shows, and the hotkeys need the focus back.
  select.value = current.value;
  select.blur();
  emit("command", category ? { type: "choices", enabled: true, category } : { type: "choices", enabled: false });
}
</script>

<template>
  <div class="choice-picker">
    <select class="choice-select" :class="{ on: open }" aria-label="Multiple choice" :value="current" :disabled="!guessing || state?.teamEvent !== null" @change="onChange">
      <option value="">{{ open ? "Turn off multiple choice" : "Multiple choice" }}</option>
      <option v-for="item in items" :key="item.id" :value="item.id" :disabled="Boolean(item.reason)">
        {{ open && item.id === current ? `Asking: ${item.label}` : item.label }}{{ item.reason && guessing ? " - not known" : "" }}
      </option>
    </select>
    <p v-if="status" class="choice-status" role="status">{{ status }}</p>
  </div>
</template>

<style scoped>
.choice-picker {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.choice-select {
  width: 100%;
  padding: 7px 10px;
  border: 2px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.choice-select.on {
  border-color: var(--pass);
  color: var(--pass);
}

.choice-select:disabled {
  opacity: 0.45;
  cursor: default;
}

.choice-status {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}
</style>
