<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { RULES_SIZE_RANGE } from "~/utils/partyOptions";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const { draft: options, update } = usePartyOptions(() => props.state, (command) => emit("command", command));

const MAX = 2000;
const draft = ref(props.state.rules);
const editing = ref(false);

// The server's copy wins unless the host is typing.
watch(() => props.state.rules, (text) => {
  if (!editing.value) draft.value = text;
});

const dirty = computed(() => draft.value !== props.state.rules);

function save() {
  if (dirty.value) emit("command", { type: "rules", text: draft.value });
}
</script>

<template>
  <section class="rules" aria-labelledby="rules-title">
    <h2 id="rules-title" class="rules-title">Rules</h2>
    <textarea
      v-model="draft"
      class="rules-text"
      rows="6"
      :maxlength="MAX"
      placeholder="One rule per line, for example: Buzz in before you answer. Wrong answers lock you out for the song."
      aria-label="Game rules"
      @focus="editing = true"
      @blur="editing = false; save()"
      @keydown.stop
    />
    <div class="rules-foot">
      <span class="rules-count">{{ draft.length }} / {{ MAX }}. They show above the scores on the display.</span>
      <button type="button" class="rules-save" :disabled="!dirty" @click="save">Save</button>
    </div>
    <label class="rules-size">
      <span>Text size on the display</span>
      <input
        type="range"
        :min="RULES_SIZE_RANGE.min"
        :max="RULES_SIZE_RANGE.max"
        step="5"
        :value="options.rulesSize"
        @input="update({ rulesSize: Number(($event.target as HTMLInputElement).value) })"
      />
      <span class="rules-size-value">{{ options.rulesSize }}%</span>
    </label>
  </section>
</template>

<style scoped>
.rules {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rules-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
}

.rules-save {
  padding: 6px 14px;
  border: 1px solid var(--accent);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--accent);
  font-family: var(--font-sans);
  font-weight: 700;
  cursor: pointer;
}

.rules-save:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.rules-text {
  resize: vertical;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 15px;
}

.rules-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.rules-size {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  font-weight: 700;
}

.rules-size input {
  flex: 1;
  min-width: 80px;
}

.rules-size-value {
  min-width: 3.2em;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.rules-count {
  color: var(--muted);
  font-size: 12px;
}
</style>
