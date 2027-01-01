<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { commandStatus, paletteCommandById, type PaletteLocal, type PartyPaletteCommand } from "~/utils/partyPalette";

const props = defineProps<{ state: PartyHostState | null; local: PaletteLocal }>();
const emit = defineEmits<{ pick: [command: PartyPaletteCommand]; more: []; command: [command: PartyHostCommand] }>();

const { pins } = usePartyHostPins();

const buttons = computed(() =>
  pins.value
    .map(paletteCommandById)
    .filter((command): command is PartyPaletteCommand => command !== null)
    .map((command) => ({ command, ...commandStatus(command, props.state, props.local) })),
);

const strip = ref<HTMLElement | null>(null);
const more = reactive({ before: false, after: false });

function measure() {
  const el = strip.value;
  if (!el) return;
  more.before = el.scrollLeft > 1;
  more.after = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
}

/** A plain mouse wheel moves the strip sideways, until it reaches an end. */
function onWheel(event: WheelEvent) {
  const el = strip.value;
  if (!el || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
  if (event.deltaY < 0 ? !more.before : !more.after) return;
  event.preventDefault();
  el.scrollLeft += event.deltaY;
}

let observer: ResizeObserver | null = null;
onMounted(() => {
  observer = new ResizeObserver(measure);
  if (strip.value) observer.observe(strip.value);
  measure();
});
onBeforeUnmount(() => observer?.disconnect());
// Labels such as Lock and Reset buzzers change width with the game.
onUpdated(measure);
</script>

<template>
  <div class="pinned">
    <div ref="strip" class="strip" :class="{ before: more.before, after: more.after }" role="group" aria-label="Pinned controls" @scroll.passive="measure" @wheel="onWheel">
      <template v-for="button in buttons" :key="button.command.id">
        <PartyRandomPart v-if="state && button.command.id === 'songPart'" :state="state" @command="emit('command', $event)" />
        <PartyChoicePicker v-else-if="button.command.id === 'choices'" class="pin-choices" :state="state" @command="emit('command', $event)" />
        <button
          v-else
          type="button"
          class="pin-btn"
          :class="{ on: button.on, panel: button.command.kind === 'jump' }"
          :disabled="Boolean(button.reason)"
          :title="button.reason ?? (button.command.hotkey ? `${commandTitle(button.command, state)} (${button.command.hotkey})` : commandTitle(button.command, state))"
          :aria-pressed="button.on ?? undefined"
          @click="emit('pick', button.command)"
        >
          {{ commandTitle(button.command, state) }}
        </button>
      </template>
    </div>
    <button type="button" class="pin-btn more" @click="emit('more')">More...</button>
  </div>
</template>

<style scoped>
.pinned {
  display: flex;
  align-items: center;
  gap: 6px;
}

.strip {
  --fade-before: 0px;
  --fade-after: 0px;
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
  mask-image: linear-gradient(to right, transparent, #000 var(--fade-before), #000 calc(100% - var(--fade-after)), transparent);
}

.strip.before {
  --fade-before: 24px;
}

.strip.after {
  --fade-after: 24px;
}

.strip > :deep(*) {
  flex: none;
  white-space: nowrap;
}

.pin-btn {
  flex: none;
  padding: 3px 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.pin-choices {
  flex-direction: row;
  align-items: center;
}

.pin-choices :deep(.choice-select) {
  width: auto;
  padding: 3px 6px;
  border-width: 1px;
  font-size: 13px;
}

.strip :deep(.part button),
.strip :deep(.part input) {
  padding: 3px 6px;
}

.pin-btn.panel {
  border-style: dashed;
}

.pin-btn.on {
  border-color: var(--pass);
  color: var(--pass);
}

.pin-btn.more {
  border-color: var(--accent-secondary);
  color: var(--accent-secondary);
}

.pin-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

@media (pointer: coarse) {
  .pin-btn {
    min-height: 36px;
  }
}
</style>
