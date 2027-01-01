<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { editRuleColors, paintRules, ruleRuns, RULES_MAX, type RuleColor } from "#shared/partyRules";
import { RULES_SIZE_RANGE } from "~/utils/partyOptions";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const { draft: options, update } = usePartyOptions(() => props.state, (command) => emit("command", command));

const palette = [
  ["Green", "#70e59c"], ["Gold", "#ffd166"], ["Coral", "#ff827a"],
  ["Pink", "#ffa0cc"], ["Lilac", "#c8a6ff"], ["Blue", "#7bcaff"],
] as const;
const editor = useTemplateRef<HTMLTextAreaElement>("editor");
const preview = useTemplateRef<HTMLElement>("preview");
const draft = ref(props.state.rules);
const colors = ref<RuleColor[]>(props.state.ruleColors);
const runs = computed(() => ruleRuns(draft.value, colors.value));
const custom = ref("#70e59c");
const selected = ref(false);
const editing = ref(false);
const dirty = computed(() => draft.value !== props.state.rules || JSON.stringify(colors.value) !== JSON.stringify(props.state.ruleColors));

watch(() => [props.state.rules, props.state.ruleColors] as const, ([text, ranges]) => {
  if (editing.value) return;
  draft.value = text;
  colors.value = ranges;
});

function save() {
  if (dirty.value) emit("command", { type: "rules", text: draft.value, colors: colors.value });
}

function syncScroll() {
  if (preview.value && editor.value) preview.value.scrollTop = editor.value.scrollTop;
}

function selection() {
  const input = editor.value;
  selected.value = !!input && input.selectionEnd > input.selectionStart;
}

function inputText() {
  const input = editor.value!;
  colors.value = editRuleColors(draft.value, input.value, input.selectionStart, colors.value);
  draft.value = input.value;
  selection();
  nextTick(syncScroll);
}

function paint(color: string) {
  const input = editor.value!;
  const { selectionStart: start, selectionEnd: end } = input;
  if (start === end) return;
  colors.value = paintRules(draft.value, colors.value, start, end, color);
  input.focus({ preventScroll: true });
  input.setSelectionRange(start, end);
  save();
}
</script>

<template>
  <section class="rules" aria-labelledby="rules-title">
    <h2 id="rules-title" class="rules-title">Rules</h2>
    <div class="rule-colors" role="group" aria-label="Selected text color">
      <span>Select text to color</span>
      <button v-for="[name, color] in palette" :key="name" type="button" class="swatch" :style="{ backgroundColor: color }"
        :title="name" :aria-label="name" :disabled="!selected" @mousedown.prevent @click="paint(color)" />
      <input type="color" v-model="custom" title="Custom color" aria-label="Custom color" :disabled="!selected" @change="paint(($event.target as HTMLInputElement).value)" />
      <button type="button" class="clear-color" :disabled="!selected" @mousedown.prevent @click="paint('')">Reset color</button>
    </div>
    <div class="rule-editor">
      <div ref="preview" class="rules-text preview" aria-hidden="true"><span v-for="(run, i) in runs" :key="i" :style="{ color: run.color }">{{ run.text }}</span>{{ draft.endsWith("\n") ? " " : "" }}</div>
      <textarea
        ref="editor"
        :value="draft"
        class="rules-text"
        rows="6"
        :maxlength="RULES_MAX"
        placeholder="One rule per line"
        aria-label="Game rules"
        @input="inputText"
        @scroll="syncScroll"
        @select="selection"
        @keyup="selection"
        @click="selection"
        @focus="editing = true"
        @blur="editing = false; save()"
        @keydown.stop
      />
    </div>
    <div class="rules-foot">
      <span class="rules-count">{{ draft.length }} / {{ RULES_MAX }}. They show above the scores on the display.</span>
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

.rule-colors {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  color: var(--muted);
  font-size: 13px;
}

.swatch, .rule-colors input {
  width: 24px;
  height: 24px;
  border: 1px solid var(--border);
  border-radius: 50%;
  padding: 0;
  cursor: pointer;
}

.swatch:enabled:hover { outline: 2px solid var(--text); }
.rule-colors input { border-radius: 4px; }
.rule-colors :disabled { opacity: 0.55; cursor: default; }
.clear-color { background: none; border: none; color: var(--text); cursor: pointer; font: inherit; }

.rule-editor {
  position: relative;
  background: var(--surface-sunken);
  border-radius: var(--radius-sm);
}

/* Keep native textarea selection, paste, undo and keyboard navigation over the colored text. */
.rules-text {
  display: block;
  width: 100%;
  box-sizing: border-box;
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: break-word;
  line-height: 1.45;
  scrollbar-gutter: stable;
  overflow: auto;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 15px;
}

.preview {
  position: absolute;
  inset: 0;
  pointer-events: none;
  border-color: transparent;
  scrollbar-width: auto;
  overflow: hidden;
}

textarea.rules-text {
  position: relative;
  resize: vertical;
  color: transparent;
  caret-color: var(--text);
}

textarea.rules-text::selection { background: color-mix(in srgb, var(--accent) 35%, transparent); color: transparent; }
textarea.rules-text::placeholder { color: var(--muted); }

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
