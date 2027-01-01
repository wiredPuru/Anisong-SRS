<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { measureRows, readingRow, scrollToRow } from "~/utils/partyShowList";

/** Wraps the host's openings and endings list, which the display can show and scroll along with. */
const { focused } = usePartyHostStyle();
const props = defineProps<{ state: PartyHostState; token: string }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

type Group = "current" | "other";
const initialGroup = ref<Group | null>(null);
function requestList(group: Group) {
  initialGroup.value = group;
  emit("command", { type: "loadHistory", token: props.token });
}

const SEND_THROTTLE_MS = 120;
const box = ref<HTMLElement | null>(null);
let timer: ReturnType<typeof setTimeout> | null = null;

const revealed = computed(() => props.state.phase === "revealed");
const note = computed(() => {
  if (!revealed.value) return null;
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
    <label v-if="!focused" :title="revealed ? undefined : 'Available after reveal'" class="show-list-toggle" :class="{ off: !revealed }" data-palette-target="option-show-list">
      <input type="checkbox" :checked="state.showList" :disabled="!revealed" @change="emit('command', { type: 'showList', enabled: ($event.target as HTMLInputElement).checked })" />
      Show song list on screen
    </label>
    <p v-if="note" class="show-list-note">{{ note }}</p>
    <!-- Folding a group moves what is on view without a scroll; toggle does not bubble. -->
    <div v-if="state.themeHistory === null" class="list-requests">
      <button type="button" @click="requestList('current')">▸ Openings and endings</button>
      <button type="button" @click="requestList('other')">▸ Other seasons and films</button>
      <small v-if="initialGroup || state.showList" role="status">Loading song list</small>
    </div>
    <small v-else-if="!state.themeHistory.length" role="status">No song list available.</small>
    <div v-else ref="box" class="show-list-box" @scroll.passive="onScroll" @toggle.capture="onScroll">
      <small v-if="initialGroup === 'other' && !state.themeHistory.some(show => !show.current)">No other seasons or films found.</small>
      <slot :initial-group="initialGroup" />
    </div>
  </div>
</template>

<style scoped>
.show-list-host {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.list-requests {
  display: flex;
  gap: 4px 12px;
  flex-wrap: wrap;
}

.list-requests button {
  padding: 3px 0;
  border: 0;
  background: none;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.list-requests button:hover { color: var(--accent); }

.show-list-toggle {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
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
