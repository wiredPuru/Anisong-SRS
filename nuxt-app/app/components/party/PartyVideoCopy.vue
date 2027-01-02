<script setup lang="ts">
import type { PartyHostState } from "~/composables/usePartyHost";

// The host's private copy of a YouTube video. It follows the display, or stays a
// set number of seconds ahead of it, until one of its own controls is used, then
// runs on its own until Sync. Only "Move display here" reaches the display.
const props = defineProps<{ state: PartyHostState; token: string }>();
const emit = defineEmits<{ move: [seconds: number] }>();

const JUMPS = [-10, -5, 5, 10];
const TICK_MS = 200;

const { shown, toggle } = usePartyPreview();
const { ahead, setAhead } = usePartyCopyAhead();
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
  const seconds = previewSeek(element.currentTime, jumpTarget(displayTime.value!, ahead.value, duration.value));
  if (seconds !== null) element.currentTime = seconds;
  // Playing on from the end would start over, and a copy that is ahead gets there first.
  if (report.value.playing && element.paused && !element.ended) void element.play().catch(() => {});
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

// A copy that is still loading goes there once it knows its length.
let wanted: number | null = null;
function show(seconds: number) {
  if (!shown.value) toggle();
  void nextTick(() => {
    if (!video.value || video.value.readyState < 1) wanted = seconds;
    else moveTo(seconds);
  });
}
defineExpose({ show });

function toggleFast() {
  synced.value = false;
  fast.value = !fast.value;
}

function sync() {
  fast.value = false;
  synced.value = true;
  follow();
}

// It keeps showing this spot until the display reports from there.
function moveDisplay() {
  emit("move", Math.round(time.value * 10) / 10);
  fast.value = false;
  synced.value = true;
}

function stayAhead(seconds: number) {
  setAhead(seconds);
  sync();
}
const gap = computed(() => (displayTime.value === null ? 0 : Math.round(time.value - displayTime.value)));
const status = computed(() => {
  if (!synced.value) return gapLabel(time.value, displayTime.value);
  return ahead.value ? `Staying ${ahead.value}s ahead of the display` : "In sync with the display";
});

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
  if (wanted === null) return follow();
  moveTo(wanted);
  wanted = null;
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
        <span v-if="shown && !failed" class="copy-status" :class="{ off: !synced }" role="status">{{ status }}</span>
      </p>
      <button
        v-if="shown && !failed && !synced"
        type="button"
        class="copy-btn copy-sync"
        :disabled="!report || gap === 0"
        title="Move everyone's screen to where your copy is"
        @click="moveDisplay"
      >
        Move display here
      </button>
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
      <div class="copy-row copy-buttons">
        <label class="copy-ahead">
          Stay ahead by
          <PartyNumberInput class="copy-seconds" min="0" :max="MAX_AHEAD_SECONDS" step="1" :value="ahead" @change="stayAhead(Number(($event.target as HTMLInputElement).value))" />
          seconds
        </label>
        <button v-if="!synced && gap > 0 && gap <= MAX_AHEAD_SECONDS" type="button" class="copy-btn on" @click="stayAhead(gap)">Stay {{ gap }}s ahead</button>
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

.copy-head {
  flex-wrap: wrap;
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

.copy-ahead {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.copy-seconds {
  width: 64px;
  padding: 4px 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font: inherit;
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
