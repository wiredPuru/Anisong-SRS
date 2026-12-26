<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const lightningRunning = computed(() => props.state.lightning !== null);
</script>

<template>
  <section class="live" aria-labelledby="live-title">
    <h2 id="live-title" class="live-title">Help this song</h2>
    <p class="live-note">
      Applies to the song on screen only, whenever you like. {{ lightningRunning ? "A lightning round is running and takes over the picture." : "" }}
    </p>

    <PartyChoicePicker :state="state" class="live-choices" @command="emit('command', $event)" />
    <p class="live-hint">
      Pick what to ask and it goes to the phones and the screen. Right picks score when you reveal, and asking something else clears the picks so far.
      Names are written by your Claude subscription, one short request a song.
    </p>
  </section>
</template>

<style scoped>
.live {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.live-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
}

.live-note,
.live-hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.live-choices {
  align-self: flex-start;
}
</style>
