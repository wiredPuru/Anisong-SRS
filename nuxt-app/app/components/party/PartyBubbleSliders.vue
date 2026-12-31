<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { BUBBLE_SLIDERS, DEFAULT_BUBBLES, type PartyBubbles } from "~/utils/partyOptions";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const { draft, update } = usePartyOptions(() => props.state, (command) => emit("command", command));
const SEND_THROTTLE_MS = 150;
/** With random bubbles the sliders start from what this song got, and change this song only. */
const random = computed(() => props.state.effects.random === true || draft.value.randomBubbles);
const songLook = ref<PartyBubbles | null>(null);
const look = computed(() => (random.value ? songLook.value ?? props.state.bubbles : draft.value.bubbles));
/** A look picked by chance only exists once bubbles are on screen. */
const locked = computed(() => random.value && props.state.effects.picture !== "bubbles");
const changed = computed(() => BUBBLE_SLIDERS.some(({ id }) => draft.value.bubbles[id] !== DEFAULT_BUBBLES[id]));

let timer: ReturnType<typeof setTimeout> | null = null;

function drop() {
  if (timer) clearTimeout(timer);
  timer = null;
  songLook.value = null;
}

function change(id: keyof PartyBubbles, value: number) {
  const bubbles = { ...look.value, [id]: value };
  if (!random.value) return update({ bubbles });
  songLook.value = bubbles;
  timer ??= setTimeout(() => {
    timer = null;
    if (songLook.value) emit("command", { type: "bubbleLook", bubbles: songLook.value });
  }, SEND_THROTTLE_MS);
}

watch(() => props.state.bubbles, () => {
  if (!timer) songLook.value = null;
});
// A change still waiting belongs to the song it was made on.
watch([() => props.state.queue[props.state.index]?.token, random], drop);
onBeforeUnmount(drop);
</script>

<template>
  <div class="bubble-sliders" role="group" aria-label="Bubbles">
    <label class="bubble-random">
      <input
        type="checkbox"
        :checked="random"
        :disabled="state.effects.random === true"
        @change="update({ randomBubbles: ($event.target as HTMLInputElement).checked })"
      />
      Random look for every song
    </label>
    <label v-for="row in BUBBLE_SLIDERS" :key="row.id" class="bubble-row">
      <span>{{ row.label }}</span>
      <input
        type="range"
        :min="row.min"
        :max="row.max"
        step="5"
        :value="look[row.id]"
        :disabled="locked"
        @input="change(row.id, Number(($event.target as HTMLInputElement).value))"
      />
      <span class="bubble-value">{{ look[row.id] }}%</span>
    </label>
    <p v-if="random && !locked" class="bubble-note">Changes here are for this song. The next one gets its own look.</p>
    <button v-if="changed && !random" type="button" class="bubble-reset" @click="update({ bubbles: { ...DEFAULT_BUBBLES } })">Usual bubbles</button>
  </div>
</template>

<style scoped>
.bubble-sliders {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.bubble-row {
  display: grid;
  grid-template-columns: 6.5em minmax(0, 1fr) 3.5em;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  font-weight: 700;
}

.bubble-random {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
}

.bubble-note {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.bubble-value {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.bubble-reset {
  align-self: flex-start;
  padding: 4px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface);
  color: var(--text);
  font: 700 13px var(--font-sans);
  cursor: pointer;
}
</style>
