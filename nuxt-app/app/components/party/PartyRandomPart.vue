<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { SONG_PART_RANGE } from "~/utils/partyOptions";
import { parsePartSeconds } from "~/utils/partySongPart";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();
const { draft: options, update } = usePartyOptions(() => props.state, (command) => emit("command", command));
function setPartSeconds(input: HTMLInputElement) {
  const seconds = parsePartSeconds(input.value, SONG_PART_RANGE);
  if (seconds !== null) update({ songPart: { ...options.value.songPart, seconds } });
  input.value = String(options.value.songPart.seconds);
}
</script>

<template>
  <div class="part">
    <button type="button" :aria-pressed="options.songPart.enabled" title="Play a random excerpt from each song starting next song"
      @click="update({ songPart: { ...options.songPart, enabled: !options.songPart.enabled } })">Random part</button>
    <PartyNumberInput aria-label="Seconds of each song to play" :min="SONG_PART_RANGE.min" :max="SONG_PART_RANGE.max"
      :value="options.songPart.seconds" @change="setPartSeconds($event.target as HTMLInputElement)" @keydown.stop />s
  </div>
</template>

<style scoped>
.part {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 13px;
}
button, input {
  padding: 4px 6px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  color: var(--text);
  font: inherit;
  font-weight: 700;
}
button { cursor: pointer; }
button[aria-pressed="true"] { border-color: var(--pass); color: var(--pass); }
input { width: 4.5em; }
</style>
