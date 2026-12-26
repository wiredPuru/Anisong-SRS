<script setup lang="ts">
import type { PartyCensorBox } from "~/composables/usePartyHost";

const props = defineProps<{ index: number; title: string; clipKey: string; boxes: PartyCensorBox[]; blur: number; startAt: number }>();
const emit = defineEmits<{ remove: [box: number]; close: [] }>();

const src = `/api/party/host/censor-clip?${new URLSearchParams({ index: String(props.index), key: props.clipKey })}`;
const panel = ref<HTMLElement | null>(null);
const video = ref<HTMLVideoElement | null>(null);
const time = ref(props.startAt);
const duration = ref(0);
const aspect = ref(16 / 9);
const playing = ref(false);
// Silent at first: the party's own song may be playing from this computer.
const muted = ref(true);
const outlineOnly = ref(false);
const failed = ref(false);
const showing = computed(() => censorBoxesAt(props.boxes, time.value));

function play() {
  void video.value?.play().catch(() => {});
}
function toggle() {
  if (video.value?.paused) play();
  else video.value?.pause();
}
function seek(seconds: number) {
  if (!video.value) return;
  video.value.currentTime = seconds;
  time.value = seconds;
}
function watchBox(box: PartyCensorBox) {
  seek(Math.max(0, box.start - 1));
  play();
}
function remove(box: number) {
  emit("remove", box);
  // The pressed button is about to go, and its focus with it; keys must stay in here.
  panel.value?.focus();
}
function onLoaded() {
  const element = video.value;
  if (!element) return;
  duration.value = Number.isFinite(element.duration) ? element.duration : 0;
  if (element.videoWidth) aspect.value = element.videoWidth / element.videoHeight;
  seek(props.startAt);
  play();
}

// timeupdate fires about four times a second, too coarse to judge a box's edges.
let frame = 0;
function tick() {
  if (video.value && !video.value.seeking) time.value = video.value.currentTime;
  frame = requestAnimationFrame(tick);
}
onMounted(() => {
  panel.value?.focus();
  frame = requestAnimationFrame(tick);
});
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <Teleport to="body">
    <!-- Keys stop here, so Space plays this preview and never the party. -->
    <div class="backdrop" @click.self="emit('close')" @keydown.stop @keydown.esc="emit('close')">
      <div ref="panel" class="preview" role="dialog" aria-modal="true" :aria-label="`Title card preview for ${title}`" tabindex="-1" @keydown.space.self.prevent="toggle">
        <div class="preview-head">
          <h2 class="preview-title">{{ title }}</h2>
          <button type="button" class="preview-close" aria-label="Close" @click="emit('close')">&#10005;</button>
        </div>
        <p class="preview-hint">Only you see this. It doesn't change what's on the party screen.</p>
        <div class="frame" :style="{ '--clip-aspect': aspect }">
          <video ref="video" :src="src" :muted="muted" playsinline preload="auto" @loadedmetadata="onLoaded" @play="playing = true" @pause="playing = false" @error="failed = true" @click="toggle" />
          <template v-for="(box, i) in showing" :key="i">
            <span v-if="outlineOnly" class="area" :style="{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }" />
            <PartyCensorArea v-else :source="video" :box="box" :blur="blur" />
          </template>
          <p v-if="failed" class="preview-failed" role="alert">This clip could not be played.</p>
        </div>
        <div class="controls">
          <button type="button" class="preview-btn" @click="toggle">{{ playing ? "Pause" : "Play" }}</button>
          <input class="scrub" type="range" min="0" :max="duration || 1" step="0.1" :value="time" aria-label="Position" :aria-valuetext="clipTimeLabel(time)" @input="seek(Number(($event.target as HTMLInputElement).value))" />
          <span class="preview-time">{{ clipTimeLabel(Math.floor(time)) }}</span>
          <button type="button" class="preview-btn" :aria-pressed="!muted" @click="muted = !muted">{{ muted ? "Sound off" : "Sound on" }}</button>
          <label class="outline-toggle"><input v-model="outlineOnly" type="checkbox" /> Outline instead of blur</label>
        </div>
        <ul v-if="boxes.length" class="areas">
          <li v-for="(box, i) in boxes" :key="i" class="area-row" :class="{ now: showing.includes(box) }">
            <button type="button" class="preview-btn" @click="watchBox(box)">&#9654; {{ CENSOR_KIND_LABELS[box.kind] }}, {{ clipTimeLabel(box.start) }} to {{ clipTimeLabel(box.end) }}</button>
            <button type="button" class="preview-btn danger" :aria-label="`Remove the ${CENSOR_KIND_LABELS[box.kind].toLowerCase()} blur at ${clipTimeLabel(box.start)}`" @click="remove(i)">Remove</button>
          </li>
        </ul>
        <p v-else class="preview-hint">Nothing is blurred in this clip.</p>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: var(--scrim);
}

.preview {
  width: min(900px, 100%);
  max-height: calc(100vh - 32px);
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 20px;
  overflow-y: auto;
  border: 2px solid var(--outline);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  box-shadow: var(--shadow-soft);
}

.preview:focus {
  outline: none;
}

.preview-head,
.controls,
.area-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.preview-title {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-family: var(--font-display);
  font-size: 20px;
}

.preview-close {
  border: none;
  background: none;
  color: var(--muted);
  font-size: 18px;
  cursor: pointer;
}

.preview-hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

/* Sized to the picture's own shape, so the areas land on it exactly. */
.frame {
  position: relative;
  flex: none;
  align-self: center;
  width: min(100%, calc(56vh * var(--clip-aspect)));
  aspect-ratio: var(--clip-aspect);
  overflow: hidden;
  background: var(--surface-raised);
}

.frame video {
  display: block;
  width: 100%;
  height: 100%;
}

.area {
  position: absolute;
  border: 2px solid var(--fail);
  border-radius: 3px;
  pointer-events: none;
}

.preview-failed {
  position: absolute;
  inset: 0;
  margin: auto;
  height: fit-content;
  color: var(--fail);
  text-align: center;
}

.scrub {
  flex: 1 1 160px;
}

.preview-time {
  min-width: 40px;
  font-variant-numeric: tabular-nums;
}

.outline-toggle {
  font-size: 13px;
}

.preview-btn {
  padding: 5px 12px;
  border: 1px solid var(--accent);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--accent);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.preview-btn.danger {
  border-color: var(--fail);
  color: var(--fail);
}

.areas {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.area-row {
  justify-content: space-between;
}

.area-row.now .preview-btn:first-child {
  background: var(--surface-raised);
}
</style>
