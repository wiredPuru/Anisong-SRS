<script setup lang="ts">
import type { PartyHostState, PartySongCensor } from "~/composables/usePartyHost";

// The host's own silent, unblurred copy of the song on the display, kept in
// step with it, with the areas the display is blurring outlined.
const props = defineProps<{ state: PartyHostState; token: string; censor: PartySongCensor | null }>();

const { shown, toggle } = usePartyPreview();
const video = ref<HTMLVideoElement | null>(null);
const aspect = ref(16 / 9);
const failed = ref(false);
const clipTime = ref(0);

const report = computed(() => (props.state.position?.token === props.token ? props.state.position : null));
let reportedAt = 0;

const isYoutube = computed(() => props.state.queue[props.state.index]?.video === true);
const guessing = computed(() => props.state.phase === "guessing");
const blurs = computed(() => (guessing.value ? blursAt(props.censor?.boxes ?? [], clipTime.value) : []));
const status = computed(() => {
  if (!guessing.value) return "Revealed, nothing is blurred";
  if (blurs.value.length) return "Blurred on the display now";
  return props.censor?.boxes.length ? "Not blurred right now" : queueCensorStatus({ censor: props.censor }).label;
});
const outline = (box: { x: number; y: number; w: number; h: number }) => ({ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` });

function follow() {
  const element = video.value;
  if (!element || !report.value || element.readyState < 1) return;
  const seconds = previewSeek(element.currentTime, displayTimeNow(report.value, performance.now() - reportedAt));
  if (seconds !== null) element.currentTime = seconds;
  if (report.value.playing && element.paused) void element.play().catch(() => {});
  else if (!report.value.playing && !element.paused) element.pause();
}

watch(report, () => {
  reportedAt = performance.now();
  follow();
}, { immediate: true });

function onMetadata() {
  const element = video.value;
  if (element?.videoWidth) aspect.value = element.videoWidth / element.videoHeight;
  follow();
}

let frame = 0;
function tick() {
  if (video.value) clipTime.value = video.value.currentTime;
  frame = requestAnimationFrame(tick);
}
onMounted(tick);
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <div class="preview">
    <div class="preview-head">
      <span class="preview-title">{{ isYoutube ? "Preview" : "Uncensored view" }}</span>
      <button type="button" class="preview-btn" :aria-expanded="shown" @click="toggle">{{ shown ? "Hide" : "Show" }}</button>
    </div>
    <template v-if="shown">
      <p v-if="failed" class="preview-status">The video could not be loaded here.</p>
      <template v-else>
        <div class="preview-frame" :style="{ aspectRatio: aspect }">
          <video
            ref="video"
            :src="`/api/party/host/clip?t=${token}`"
            muted
            playsinline
            disablepictureinpicture
            preload="auto"
            aria-label="The current song's video without blurs"
            @loadedmetadata="onMetadata"
            @error="failed = true"
          />
          <span v-for="(box, i) in blurs" :key="i" class="preview-outline" :style="outline(box)" />
        </div>
        <p v-if="!isYoutube" class="preview-status" :class="{ on: blurs.length }">{{ status }}</p>
      </template>
    </template>
  </div>
</template>

<style scoped>
.preview {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.preview-title {
  color: var(--accent-secondary);
  font-size: 14px;
  font-weight: 700;
}

.preview-btn {
  padding: 4px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.preview-frame {
  position: relative;
  width: 100%;
  max-width: 340px;
  overflow: hidden;
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
}

.preview-frame video {
  display: block;
  width: 100%;
  height: 100%;
}

.preview-outline {
  position: absolute;
  box-sizing: border-box;
  border: 3px solid var(--fail);
  border-radius: var(--radius-sm);
  pointer-events: none;
}

.preview-status {
  color: var(--muted);
  font-size: 13px;
}

.preview-status.on {
  color: var(--fail);
  font-weight: 700;
}
</style>
