<script setup lang="ts">
import { type PartyClock, songProgress } from "~/utils/partySongClock";
import { clockLabel } from "~/utils/partyVideoCopy";

/** How far into the song the screen is, and the time left. */
const props = defineProps<{ clock: PartyClock | null }>();

const TICK_MS = 250;
// Counted from when the clock arrived, since a phone's own clock can be off.
const since = ref(0);
let arrivedAt = 0;
let ticker: ReturnType<typeof setInterval> | undefined;
const tick = () => (since.value = (performance.now() - arrivedAt) / 1000);

watch(() => props.clock, () => {
  arrivedAt = performance.now();
  since.value = 0;
}, { immediate: true });
onMounted(() => (ticker = setInterval(tick, TICK_MS)));
onBeforeUnmount(() => clearInterval(ticker));

const progress = computed(() => songProgress(props.clock, since.value));
</script>

<template>
  <div class="song-progress">
    <div class="song-bar" role="progressbar" aria-label="Song progress" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round((progress?.fraction ?? 0) * 100)">
      <span class="song-bar-fill" :style="{ transform: `scaleX(${progress?.fraction ?? 0})` }" />
    </div>
    <span class="song-left"><strong>{{ clockLabel(progress?.left) }}</strong> left</span>
  </div>
</template>

<style scoped>
.song-progress {
  display: flex;
  align-items: center;
  gap: 12px;
}

.song-bar {
  flex: 1;
  height: 14px;
  overflow: hidden;
  border: 2px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-sunken);
}

.song-bar-fill {
  display: block;
  height: 100%;
  background: var(--tone-status);
  transform-origin: left;
}

.song-left {
  /* Fits "00:00" from the start, so the bar never changes length. */
  min-width: 5.6em;
  color: var(--muted);
  font-size: 15px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.song-left strong {
  color: var(--text);
  font-size: 20px;
}
</style>
