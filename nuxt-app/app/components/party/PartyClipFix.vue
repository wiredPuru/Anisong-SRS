<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";

const props = defineProps<{ item: PartyHostState["queue"][number]; index: number }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();
const { offlineMode } = useNetworkMode();

const problem = computed(() => clipProblem(props.item));
const busy = computed(() => props.item.status === "fetching");
const switchLabel = computed(() => {
  if (props.item.provider === "local") return "Try another source";
  return `Switch to ${props.item.provider === "animethemes" ? "AnisongDB" : "AnimeThemes"}`;
});
</script>

<template>
  <div class="clip-fix">
    <p v-if="problem" class="clip-problem" role="status">{{ problem }}</p>
    <template v-if="!offlineMode">
      <button v-if="item.origin === 'stream'" type="button" class="fix-btn" :disabled="busy" @click="emit('command', { type: 'queueRetry', index })">&#8635; Retry download</button>
      <button
        v-if="item.canSwap"
        type="button"
        class="fix-btn"
        :disabled="busy"
        title="Plays this song from the other provider for this game only, even if Clip source excludes it"
        @click="emit('command', { type: 'queueSwapSource', index })"
      >&#8644; {{ switchLabel }}</button>
    </template>
    <p v-else-if="problem" class="clip-problem">Offline mode is on, so it can't be downloaded again.</p>
  </div>
</template>

<style scoped>
.clip-fix {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.clip-problem {
  flex-basis: 100%;
  margin: 0;
  color: var(--fail);
  font-size: 13px;
  font-weight: 700;
}

.fix-btn {
  flex: none;
  padding: 7px 14px;
  border: 1px solid var(--accent);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--accent);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.fix-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
