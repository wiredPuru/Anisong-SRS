<script setup lang="ts">
import type { MyDeck } from "~/composables/useMyDecks";
import type { GradingCategory, GradingCriterion } from "~/utils/criterionGrading";

// `inUse` is every grading this deck is already in My decks with, its own included.
const props = defineProps<{ deck: MyDeck; inUse: GradingCriterion[] }>();
const emit = defineEmits<{ changed: [] }>();

const OPTIONS: { category: GradingCategory; label: string }[] = [
  { category: "title", label: "Anime title" },
  { category: "song", label: "Song name" },
  { category: "slot", label: "OP/ED number" },
  { category: "artist", label: "Artist" },
];

const open = ref(false);
const rootRef = ref<HTMLElement | null>(null);
const checked = ref<GradingCategory[]>([]);
const saving = ref(false);
const error = ref<string | null>(null);

const draft = computed(() => buildCriterion(checked.value));
const isFree = computed(() => draft.value !== null && !props.inUse.includes(draft.value));
const hint = computed(() => {
  if (!draft.value) return "Pick at least one.";
  if (draft.value !== props.deck.criterion && !isFree.value) return "This deck is already in the list with that grading.";
  const parts = criterionCategories(draft.value);
  const shown = parts.includes("slot") && !parts.includes("title") ? " The anime is shown, since the number means nothing without it." : "";
  if (parts.length === 1) return `Asks only this. Progress is shared with every deck that asks ${describeCriterion(draft.value).spoken}.${shown}`;
  return `Each is learned on its own, so a song only asks for what you still have due.${shown}`;
});

function toggleOpen() {
  open.value = !open.value;
  checked.value = criterionCategories(props.deck.criterion);
  error.value = null;
}

async function apply(change: (criterion: GradingCriterion) => Promise<unknown>) {
  if (!draft.value || !isFree.value || saving.value) return;
  saving.value = true;
  error.value = null;
  try {
    await change(draft.value);
    open.value = false;
    emit("changed");
  } catch (err) {
    error.value = extractErrorMessage(err, "Failed to save the grading.");
  } finally {
    saving.value = false;
  }
}

const changeGrading = () => apply((criterion) => setMyDeckGrading(props.deck, criterion));
const addVersion = () => apply((criterion) => addToMyDecks({ type: props.deck.type, id: props.deck.id, criterion }));

function onWindowMouseDown(event: MouseEvent) {
  if (open.value && !rootRef.value?.contains(event.target as Node)) open.value = false;
}

function onWindowKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape") open.value = false;
}

onMounted(() => {
  window.addEventListener("mousedown", onWindowMouseDown);
  window.addEventListener("keydown", onWindowKeyDown);
});
onBeforeUnmount(() => {
  window.removeEventListener("mousedown", onWindowMouseDown);
  window.removeEventListener("keydown", onWindowKeyDown);
});
</script>

<template>
  <div ref="rootRef" class="grading">
    <button
      type="button"
      class="grading-chip"
      :class="{ open }"
      :aria-expanded="open"
      :aria-label="`${deck.label} is graded on ${describeCriterion(deck.criterion).chip}. Change`"
      @click="toggleOpen"
    >
      <span class="grading-name">{{ describeCriterion(deck.criterion).chip }}</span>
      <span class="grading-caret" aria-hidden="true">&#9662;</span>
    </button>

    <div v-if="open" class="grading-popover" role="group" :aria-label="`What ${deck.label} is graded on`">
      <strong>Graded on</strong>
      <label v-for="option in OPTIONS" :key="option.category" class="grading-option">
        <input
          type="checkbox"
          :checked="checked.includes(option.category)"
          :disabled="saving"
          @change="checked = toggleGradingCategory(checked, option.category)"
        />
        {{ option.label }}
      </label>
      <p class="grading-hint">{{ hint }}</p>
      <div class="grading-actions">
        <button type="button" class="grading-btn primary" :disabled="!isFree || saving" @click="changeGrading">Change this deck</button>
        <button type="button" class="grading-btn" :disabled="!isFree || saving" title="Keeps this deck as it is and lists it again with the grading ticked here" @click="addVersion">
          Add as another version
        </button>
      </div>
      <p v-if="error" class="grading-error" role="alert">{{ error }}</p>
    </div>
  </div>
</template>

<style scoped>
.grading {
  position: relative;
  min-width: 0;
}

.grading-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  color: var(--text);
  font: 600 13px/1.3 var(--font-sans);
  text-align: left;
  cursor: pointer;
}

.grading-chip:hover,
.grading-chip.open {
  border-color: var(--accent);
}

.grading-caret {
  flex: none;
  color: var(--muted);
  font-size: 11px;
}

.grading-popover {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 6;
  width: 290px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow-soft);
  font-size: 14px;
}

.grading-option {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.grading-hint,
.grading-error {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.grading-error {
  color: var(--fail);
}

.grading-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.grading-btn {
  padding: 8px 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: transparent;
  color: var(--text);
  font: 700 13px var(--font-sans);
  cursor: pointer;
}

.grading-btn.primary {
  border-color: transparent;
  background: var(--accent);
  color: var(--accent-ink);
}

.grading-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
