<script setup lang="ts">
import type { MyDeck, MyDeckRef, MyDeckSchedule } from "~/composables/useMyDecks";

// Whether a deck shares progress with the other decks or keeps its own.
const props = defineProps<{ deck: MyDeckRef & Pick<MyDeck, "label" | "ownSchedule" | "hasOwnProgress" | "partsInUse"> }>();
const emit = defineEmits<{ changed: [] }>();

const keeping = computed(() => keptProgressNote(props.deck.criterion, props.deck.partsInUse));
const choosing = ref(false);
const saving = ref(false);
const error = ref<string | null>(null);

async function save(schedule: MyDeckSchedule) {
  if (saving.value) return;
  saving.value = true;
  error.value = null;
  try {
    await setMyDeckSchedule(props.deck, schedule);
    choosing.value = false;
    emit("changed");
  } catch (err) {
    error.value = extractErrorMessage(err, "Failed to save the schedule.");
  } finally {
    saving.value = false;
  }
}

function toggle(input: HTMLInputElement) {
  if (props.deck.ownSchedule) void save("shared");
  else choosing.value = !choosing.value;
  // The box only shows what is saved or being chosen.
  input.checked = props.deck.ownSchedule || choosing.value;
}
</script>

<template>
  <div class="schedule" role="group" :aria-label="`Schedule of ${deck.label}`">
    <strong>Schedule</strong>
    <label class="check">
      <input type="checkbox" :checked="deck.ownSchedule || choosing" :disabled="saving" @change="toggle($event.target as HTMLInputElement)" @keydown.stop />
      Give this deck its own schedule
    </label>
    <p v-if="deck.ownSchedule" class="hint">
      What you answer here changes nothing in your other decks, and they change nothing here. Study all leaves this deck out. Untick to share
      progress again; what you did here is kept.
    </p>
    <template v-else-if="choosing">
      <p v-if="keeping" class="hint">{{ keeping.note }}</p>
      <button v-if="keeping?.everything" type="button" class="choice" :disabled="saving" @click="save('resume')">Carry on with this deck's progress</button>
      <template v-else>
        <p class="hint">Where should {{ keeping ? "the rest" : "it" }} start?<template v-if="deck.hasOwnProgress"> The last two replace what this deck had on its own before.</template></p>
        <button v-if="deck.hasOwnProgress" type="button" class="choice" :disabled="saving" @click="save('resume')">Where this deck left off</button>
        <button type="button" class="choice" :disabled="saving" @click="save('copy')">From my progress so far</button>
        <button type="button" class="choice" :disabled="saving" @click="save('fresh')">From zero, every card new</button>
      </template>
    </template>
    <p v-else class="hint">Shares its progress with your other decks.</p>
    <p v-if="error" class="hint error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.schedule {
  display: grid;
  gap: 8px;
}

.check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.error {
  color: var(--fail);
}

.choice {
  padding: 8px 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: transparent;
  color: var(--text);
  font: 700 13px var(--font-sans);
  cursor: pointer;
}

.choice:hover {
  border-color: var(--accent);
}

.choice:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
