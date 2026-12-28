<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { measureRows, readingRow, scrollToRow } from "~/utils/partyShowList";

/** Wraps the host's openings and endings list, which the display can show and scroll along with. */
const props = defineProps<{ state: PartyHostState; token: string }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const SEND_THROTTLE_MS = 120;
const box = ref<HTMLElement | null>(null);
let timer: ReturnType<typeof setTimeout> | null = null;

const revealed = computed(() => props.state.phase === "revealed");
const note = computed(() => {
  if (!revealed.value) return "Once the answer is revealed.";
  const { anime, song, slot } = props.state.revealFields;
  if (!anime || !song || !slot) return "Not on screen: the anime, song title or OP/ED number is turned off for the reveal.";
  return props.state.showList ? "On screen until the next song. It scrolls as you scroll here." : null;
});

function sendPlace() {
  timer = null;
  if (!box.value || !props.state.showList) return;
  const line = readingRow(measureRows(box.value), box.value);
  if (line !== props.state.showListLine) emit("command", { type: "showListScroll", token: props.token, line });
}

function onScroll() {
  if (props.state.showList) timer ??= setTimeout(sendPlace, SEND_THROTTLE_MS);
}

watch(() => props.state.showList, () => {
  if (box.value) box.value.scrollTop = 0;
}, { flush: "post" });

// A reloaded host panel picks up where the display is.
onMounted(() => {
  if (box.value && props.state.showList) box.value.scrollTop = scrollToRow(measureRows(box.value), props.state.showListLine, box.value);
});
onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
});
</script>

<template>
  <div class="show-list-host" :class="{ on: state.showList }">
    <label class="show-list-toggle" :class="{ off: !revealed }" data-palette-target="option-show-list">
      <input type="checkbox" :checked="state.showList" :disabled="!revealed" @change="emit('command', { type: 'showList', enabled: ($event.target as HTMLInputElement).checked })" />
      Show this list on the screen
    </label>
    <p v-if="note" class="show-list-note">{{ note }}</p>
    <!-- Folding a group moves what is on view without a scroll; toggle does not bubble. -->
    <div ref="box" class="show-list-box" @scroll.passive="onScroll" @toggle.capture="onScroll">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.show-list-host {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.show-list-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.show-list-toggle.off {
  color: var(--muted);
  cursor: default;
}

.show-list-host .show-list-note {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

/* Measured from, so rows must be offset from the box itself. */
.show-list-box {
  position: relative;
}

.on .show-list-box {
  max-height: 240px;
  padding: 6px 10px;
  overflow-y: auto;
  border: 2px solid var(--accent-secondary);
  border-radius: var(--radius-sm);
}
</style>
