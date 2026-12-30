<script setup lang="ts">
import type { ThemeSlotSelection, ThemeSlotType } from "~/utils/themeSlotAnswer";

// `primary` is a card asked for nothing but this, so it owns the round's Submit
// / Give up and the playback kick-off, as StudySongAnswer's does.
const props = defineProps<{
  disabled: boolean;
  required?: boolean;
  primary?: boolean;
}>();
const emit = defineEmits<{ "update:selection": [ThemeSlotSelection | null]; answer: []; giveUp: []; typingStarted: [] }>();

// Local only: the parent's bound selection stays null (skipped) until the
// player actually touches this control, so an untouched bonus category is
// never silently graded as a guess of "OP1". The page keys this component
// on presentationKey, forcing a fresh mount (and fresh local state) every
// card.
const type = ref<ThemeSlotType>("OP");
const number = ref(1);
const touched = ref(false);
// A required answer left untouched is graded blank, so it must not look like
// an "Opening" already picked.
const showPick = computed(() => touched.value || !(props.required || props.primary));

function emitSelection() {
  touched.value = true;
  emit("update:selection", { type: type.value, number: number.value });
}

function chooseType(next: ThemeSlotType) {
  type.value = next;
  emitSelection();
}

function onNumberInput(event: Event) {
  const raw = Number((event.target as HTMLInputElement).value);
  if (!Number.isInteger(raw)) return;
  number.value = Math.min(30, Math.max(1, raw));
  emitSelection();
}

// The one-box version is typed, "ed2" for Ending 2, with the buttons following
// along. An empty box still means number 1 once a button or letter is picked.
const typed = ref("");
const input = ref<HTMLInputElement | null>(null);
const playbackRequested = ref(false);
const PRIMARY_TYPES: { type: ThemeSlotType; label: string }[] = [
  { type: "OP", label: "Opening" },
  { type: "ED", label: "Ending" },
  { type: "IN", label: "Insert" },
];
const TYPE_KEYS: Record<string, ThemeSlotType> = { o: "OP", e: "ED", i: "IN" };

function requestPlayback() {
  if (playbackRequested.value) return;
  playbackRequested.value = true;
  emit("typingStarted");
}

function choosePrimary(next: ThemeSlotType) {
  requestPlayback();
  chooseType(next);
  input.value?.focus();
}

function onTyped() {
  typed.value = typed.value.replace(/\D/g, "").slice(0, 2);
  if (input.value) input.value.value = typed.value;
  requestPlayback();
  number.value = Math.min(30, Math.max(1, Number(typed.value) || 1));
  if (typed.value || touched.value) emitSelection();
}

function onKeydown(event: KeyboardEvent) {
  if (shouldIgnoreAnswerKey(props.disabled, event.isComposing, false, event.repeat)) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const next = TYPE_KEYS[event.key.toLowerCase()];
  if (next) {
    event.preventDefault();
    choosePrimary(next);
  } else if (event.key === " ") {
    event.preventDefault();
    requestPlayback();
  } else if (event.key === "Enter") {
    event.preventDefault();
    emit(touched.value ? "answer" : "giveUp");
  }
}

function focusIfPrimary() {
  if (props.primary && !props.disabled) nextTick(() => input.value?.focus());
}

watch(() => props.disabled, focusIfPrimary);
onMounted(focusIfPrimary);
</script>

<template>
  <div v-if="primary" class="slot-primary">
    <span class="label">OP/ED</span>
    <div class="slot-pick">
      <div class="seg" role="group" aria-label="Opening, Ending, or Insert">
        <button
          v-for="option in PRIMARY_TYPES"
          :key="option.type"
          type="button"
          class="seg-btn"
          :class="{ on: showPick && type === option.type }"
          :aria-pressed="showPick && type === option.type"
          :disabled="disabled"
          @click="choosePrimary(option.type)"
        >
          {{ option.label }}
        </button>
      </div>
      <input
        ref="input"
        v-model="typed"
        class="number-input"
        inputmode="numeric"
        autocomplete="off"
        aria-label="Opening or ending number"
        placeholder="1"
        :disabled="disabled"
        @input="onTyped"
        @keydown.stop="onKeydown"
      />
    </div>
    <p class="slot-hint">Type o, e or i and the number, like ed2. Enter submits, the right arrow gives up.</p>
    <div class="primary-actions">
      <button type="button" class="submit-btn" :disabled="disabled || !touched" @click="emit('answer')">Submit answer</button>
      <button type="button" :disabled="disabled" @click="emit('giveUp')">Give up</button>
    </div>
  </div>
  <div v-else class="theme-slot-answer" :class="{ touched, required }">
    <span class="label">{{ required ? "OP/ED (required)" : "OP/ED" }}</span>
    <div class="seg" role="group" aria-label="Opening, Ending, or Insert">
      <button
        type="button"
        class="seg-btn"
        :class="{ on: showPick && type === 'OP' }"
        :aria-pressed="showPick && type === 'OP'"
        :disabled="disabled"
        @click="chooseType('OP')"
      >
        Opening
      </button>
      <button
        type="button"
        class="seg-btn"
        :class="{ on: showPick && type === 'ED' }"
        :aria-pressed="showPick && type === 'ED'"
        :disabled="disabled"
        @click="chooseType('ED')"
      >
        Ending
      </button>
      <button
        type="button"
        class="seg-btn"
        :class="{ on: showPick && type === 'IN' }"
        :aria-pressed="showPick && type === 'IN'"
        :disabled="disabled"
        @click="chooseType('IN')"
      >
        Insert
      </button>
    </div>
    <label class="number-field">
      #
      <input
        type="number"
        min="1"
        max="30"
        step="1"
        :value="number"
        :disabled="disabled || (showPick && type === 'IN')"
        @input="onNumberInput"
      />
    </label>
  </div>
</template>

<style scoped>
.theme-slot-answer {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--glass-border);
  background: var(--glass-surface);
  backdrop-filter: var(--glass-blur);
}

.theme-slot-answer.touched {
  border-color: var(--accent-secondary);
}

.label {
  color: var(--muted);
  font-family: var(--font-sans);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.seg {
  display: flex;
  flex: none;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
}

.seg-btn {
  padding: 5px 9px;
  border: 0;
  border-left: 1px solid var(--border);
  background: none;
  color: var(--muted);
  font-family: var(--font-sans);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.seg-btn:first-child {
  border-left: 0;
  border-radius: calc(var(--radius-sm) - 1px) 0 0 calc(var(--radius-sm) - 1px);
}

.seg-btn:last-child {
  border-radius: 0 calc(var(--radius-sm) - 1px) calc(var(--radius-sm) - 1px) 0;
}

.seg-btn.on {
  background: var(--accent-secondary);
  color: var(--accent-secondary-ink);
}

.seg-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.number-field {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
}

.number-field input {
  width: 38px;
  padding: 4px 5px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  color: var(--text);
  font: inherit;
  text-align: center;
}

/* The round's only answer, laid out as the song and artist boxes are when they
   are: the pick on one row, the hint and the buttons under it. */
.slot-primary {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  grid-template-areas:
    "label pick pick"
    "hint hint actions";
  align-items: center;
  gap: 10px 12px;
  padding: 14px;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  background: var(--glass-surface-panel);
  box-shadow: var(--shadow-soft);
}

.slot-primary .label { grid-area: label; }
.slot-pick { grid-area: pick; display: flex; flex-wrap: wrap; gap: 8px; }
.slot-pick .seg-btn { padding: 9px 14px; font-size: 14px; }

.number-input {
  width: 64px;
  padding: 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  color: var(--text);
  font: inherit;
  font-size: 16px;
  text-align: center;
}

.number-input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.slot-hint { grid-area: hint; margin: 0; color: var(--muted); font-size: 12px; line-height: 1.4; }

.primary-actions { grid-area: actions; display: flex; gap: 8px; }

.primary-actions button {
  padding: 8px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.primary-actions .submit-btn {
  border-color: var(--accent);
  background: var(--accent-fill, var(--accent));
  color: var(--accent-ink);
}

.primary-actions button:disabled { opacity: 0.4; cursor: not-allowed; }

@media (max-width: 600px) {
  .theme-slot-answer:not(.required) .label {
    display: none;
  }
}
</style>
