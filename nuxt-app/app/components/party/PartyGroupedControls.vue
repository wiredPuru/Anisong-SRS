<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { groupPins } from "~/utils/partyHostPins";
import { commandStatus, paletteCommandById, type PaletteLocal, type PartyPaletteCommand } from "~/utils/partyPalette";

const props = defineProps<{ state: PartyHostState | null; local: PaletteLocal }>();
const emit = defineEmits<{ pick: [command: PartyPaletteCommand]; more: []; command: [command: PartyHostCommand] }>();

const { pins } = usePartyHostPins();

const groups = computed(() =>
  groupPins(pins.value).map((group) => ({
    ...group,
    buttons: group.pins
      .map(paletteCommandById)
      .filter((command): command is PartyPaletteCommand => command !== null)
      .map((command) => ({ command, ...commandStatus(command, props.state, props.local) })),
  })),
);

// Ending the game stops the queue in front of everyone, so it takes a second click.
const CONFIRM_MS = 4000;
const confirmingEnd = ref(false);
let confirmTimer: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(confirmTimer));
function pick(command: PartyPaletteCommand, on: boolean | null) {
  clearTimeout(confirmTimer);
  const ask = command.id === "summary" && !on && !confirmingEnd.value;
  confirmingEnd.value = ask;
  if (ask) confirmTimer = setTimeout(() => (confirmingEnd.value = false), CONFIRM_MS);
  else emit("pick", command);
}
function label(command: PartyPaletteCommand, on: boolean | null): string {
  if (command.id !== "summary") return commandTitle(command, props.state);
  return on ? "Keep playing" : confirmingEnd.value ? "Click again to end it" : "End game";
}
</script>

<template>
  <div class="pinned" role="group" aria-label="Pinned controls">
    <div v-for="(group, index) in groups" :key="group.id" class="group" role="group" :aria-label="group.title">
      <h3 class="group-title">{{ group.title }}</h3>
      <div class="group-buttons">
        <template v-for="button in group.buttons" :key="button.command.id">
          <PartyRandomPart v-if="state && button.command.id === 'songPart'" :state="state" @command="emit('command', $event)" />
          <PartyChoicePicker v-else-if="button.command.id === 'choices'" class="pin-choices" :state="state" @command="emit('command', $event)" />
          <button
            v-else
            type="button"
            class="pin-btn"
            :class="{ on: button.on, panel: button.command.kind === 'jump', asking: button.command.id === 'summary' && confirmingEnd }"
            :disabled="Boolean(button.reason)"
            :title="button.reason ?? (button.command.hotkey ? `${commandTitle(button.command, state)} (${button.command.hotkey})` : commandTitle(button.command, state))"
            :aria-pressed="button.on ?? undefined"
            @click="pick(button.command, button.on)"
          >
            {{ label(button.command, button.on) }}
          </button>
        </template>
        <button v-if="index === groups.length - 1" type="button" class="pin-btn more" @click="emit('more')">More...</button>
      </div>
    </div>
    <button v-if="!groups.length" type="button" class="pin-btn more" @click="emit('more')">More...</button>
  </div>
</template>

<style scoped>
.pinned {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.group {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  align-items: baseline;
  gap: 6px;
}

.group-buttons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.group-title {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
}

@media (max-width: 600px) {
  .group {
    grid-template-columns: minmax(0, 1fr);
  }
}

.pin-btn {
  flex: none;
  padding: 7px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.pin-choices {
  flex: 0 1 200px;
}

.pin-btn.panel {
  border-style: dashed;
}

.pin-btn.on {
  border-color: var(--pass);
  color: var(--pass);
}

.pin-btn.asking {
  border-color: var(--fail);
  color: var(--fail);
}

.pin-btn.more {
  border-color: var(--accent-secondary);
  color: var(--accent-secondary);
}

.pin-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
</style>
