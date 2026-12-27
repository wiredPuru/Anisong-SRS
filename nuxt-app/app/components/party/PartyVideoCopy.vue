<script setup lang="ts">
import type { PartyHostState } from "~/composables/usePartyHost";

// The host's private copy of a YouTube video. It follows the display until one
// of its own controls is used, then runs on its own until Sync. Nothing here
// is sent to the display.
const props = defineProps<{ state: PartyHostState; token: string }>();

const JUMPS = [-10, -5, 5, 10];
const TICK_MS = 200;

const { shown, toggle } = usePartyPreview();
const video = ref<HTMLVideoElement | null>(null);
const failed = ref(false);
const synced = ref(true);
const playing = ref(false);
const muted = ref(true);
const fast = ref(false);
const time = ref(0);
const duration = ref<number | null>(null);
const displayTime = ref<number | null>(null);

const report = computed(() => (props.state.position?.token === props.token ? props.state.position : null));
let reportedAt = 0;

function readDisplayTime() {
  displayTime.value = report.value ? displayTimeNow(report.value, performance.now() - reportedAt) : null;
}

function follow() {
  const element = video.value;
  if (!synced.value || !element || !report.value || element.readyState < 1) return;
  readDisplayTime();
  const seconds = previewSeek(element.currentTime, displayTime.value!);
  if (seconds !== null) element.currentTime = seconds;
  if (report.value.playing && element.paused) void element.play().catch(() => {});
  else if (!report.value.playing && !element.paused) element.pause();
}

watch(report, () => {
  reportedAt = performance.now();
  follow();
}, { immediate: true });

function togglePlay() {
  const element = video.value;
  if (!element) return;
  synced.value = false;
  if (element.paused) void element.play().catch(() => {});
  else element.pause();
}

function moveTo(seconds: number) {
  if (!video.value) return;
  synced.value = false;
  video.value.currentTime = seconds;
  time.value = seconds;
}

function toggleFast() {
  synced.value = false;
  fast.value = !fast.value;
}

function sync() {
  fast.value = false;
  synced.value = true;
  follow();
}

// Set on the element: browsers reset the speed on load, and Vue only writes `muted` once.
watch([video, fast, muted], () => {
  if (!video.value) return;
  video.value.playbackRate = fast.value ? 2 : 1;
  video.value.muted = muted.value;
}, { flush: "post" });

// Hiding drops the video, so showing it again starts in step.
watch(shown, () => {
  synced.value = true;
  fast.value = false;
  playing.value = false;
});

function onMetadata() {
  const seconds = video.value?.duration;
  duration.value = seconds && Number.isFinite(seconds) ? seconds : null;
  follow();
}

function tick() {
  if (video.value) time.value = video.value.currentTime;
  readDisplayTime();
}
let timer: ReturnType<typeof setInterval> | null = null;
onMounted(() => (timer = setInterval(tick, TICK_MS)));
onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<template>
  <div class="copy">
    <div class="copy-head">
      <p class="copy-title">
        Your copy
        <span v-if="shown && !failed" class="copy-status" :class="{ off: !synced }" role="status">{{ synced ? "In sync with the display" : gapLabel(time, displayTime) }}</span>
      </p>
      <button v-if="shown && !failed" type="button" class="copy-btn copy-sync" :disabled="synced || !report" @click="sync">Sync</button>
      <button type="button" class="copy-btn" :aria-expanded="shown" @click="toggle">{{ shown ? "Hide" : "Show" }}</button>
    </div>
    <p v-if="shown && failed" class="copy-status">The video could not be loaded here.</p>
    <template v-else-if="shown">
      <video
        ref="video"
        class="copy-video"
        :src="`/api/party/host/clip?t=${token}`"
        muted
        playsinline
        disablepictureinpicture
        preload="auto"
        aria-label="Your private copy of the video"
        @loadedmetadata="onMetadata"
        @play="playing = true"
        @pause="playing = false"
        @error="failed = true"
      />
      <!-- Arrows move this bar, not the display's blur. -->
      <div class="copy-row">
        <input
          type="range"
          class="copy-bar"
          min="0"
          :max="duration ?? 0"
          step="1"
          :value="time"
          :disabled="duration === null"
          aria-label="Move your copy of the video"
          @input="moveTo(Number(($event.target as HTMLInputElement).value))"
          @keydown.left.stop
          @keydown.right.stop
        />
        <span class="copy-time">{{ clockLabel(time) }} / {{ clockLabel(duration) }}</span>
      </div>
      <div class="copy-row copy-buttons">
        <button type="button" class="copy-btn" :aria-label="playing ? 'Pause your copy' : 'Play your copy'" @click="togglePlay">
          {{ playing ? "Pause" : "Play" }}
        </button>
        <button v-for="seconds in JUMPS" :key="seconds" type="button" class="copy-btn" @click="moveTo(jumpTarget(time, seconds, duration))">
          {{ seconds > 0 ? "+" : "−" }}{{ Math.abs(seconds) }}s
        </button>
        <button type="button" class="copy-btn" :class="{ on: fast }" :aria-pressed="fast" aria-label="Play your copy at double speed" @click="toggleFast">2x</button>
        <button type="button" class="copy-btn" :class="{ on: !muted }" :aria-pressed="!muted" @click="muted = !muted">Sound</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.copy {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.copy-head,
.copy-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.copy-title {
  flex: 1;
  margin: 0;
  color: var(--accent-secondary);
  font-size: 14px;
  font-weight: 700;
}

.copy-video {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
}

/* The three-column panel scrolls; the controls under the video should not need it. */
@media (min-width: 1101px) {
  .copy-video {
    max-height: max(140px, 19vh);
  }
}

.copy-bar {
  flex: 1;
  min-width: 0;
  accent-color: var(--accent);
}

.copy-time {
  color: var(--muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.copy-buttons {
  flex-wrap: wrap;
  justify-content: flex-start;
}

.copy-btn {
  padding: 4px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.copy-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.copy-btn.on {
  border-color: var(--accent);
  color: var(--accent);
}

.copy-sync {
  padding: 6px 18px;
  border: 2px solid var(--accent);
  color: var(--accent);
  font-weight: 700;
}

.copy-status {
  display: block;
  color: var(--muted);
  font-size: 13px;
  font-weight: 400;
}

.copy-status.off {
  color: var(--text);
  font-weight: 700;
}
</style>
