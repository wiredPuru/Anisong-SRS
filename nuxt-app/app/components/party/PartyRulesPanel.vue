<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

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

.rules-count {
  color: var(--muted);
  font-size: 12px;
}
</style>
