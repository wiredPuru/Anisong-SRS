<script setup lang="ts">
import { barBins, createBarFollower } from "~/utils/partyMusicBars";

const props = defineProps<{ playing: boolean; analyser: AnalyserNode | null }>();

const BARS = 40;
const REST = 0.06;

// The stand-in motion for when the sound cannot be read; fixed per mount, so a
// re-render never reshuffles it.
const bars = Array.from({ length: BARS }, (_, i) => ({
  delay: -((i * 0.37) % 1.4),
  duration: 1.1 + ((i * 7) % 9) * 0.12,
  peak: 0.35 + ((i * 13) % 10) * 0.065,
}));

const row = ref<HTMLElement | null>(null);
let frame = 0;
let last = 0;
let spectrum: Uint8Array<ArrayBuffer> | null = null;
let bins: [number, number][] = [];
const follow = createBarFollower(BARS);

function draw(now: number) {
  frame = requestAnimationFrame(draw);
  const node = props.analyser;
  const elements = row.value?.children;
  if (!node || !elements || !props.playing) {
    last = now;
    return;
  }
  if (!spectrum || spectrum.length !== node.frequencyBinCount) {
    spectrum = new Uint8Array(node.frequencyBinCount);
    bins = barBins(BARS, node.frequencyBinCount, node.context.sampleRate);
  }
  node.getByteFrequencyData(spectrum);
  const heights = follow(spectrum, bins, Math.min(0.1, (now - last) / 1000));
  last = now;
  for (let i = 0; i < BARS; i++) {
    (elements[i] as HTMLElement).style.transform = `scaleY(${(REST + (1 - REST) * heights[i]!).toFixed(3)})`;
  }
}

onMounted(() => {
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) frame = requestAnimationFrame(draw);
});
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <div class="music" :class="{ paused: !playing, live: analyser }" aria-hidden="true">
    <div ref="row" class="bars">
      <span
        v-for="(bar, i) in bars"
        :key="`b${i}`"
        class="bar"
        :style="{ animationDelay: `${bar.delay}s`, animationDuration: `${bar.duration}s`, '--peak': bar.peak }"
      />
    </div>
  </div>
</template>

<style scoped>
.music {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  overflow: hidden;
  background: radial-gradient(ellipse at 50% 60%, color-mix(in srgb, var(--accent) 10%, var(--bg)), var(--bg) 75%);
}

.bars {
  width: 76%;
  height: 46%;
  display: flex;
  align-items: center;
  gap: 1%;
}

.bar {
  flex: 1;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(to top, var(--accent), var(--accent-secondary));
  opacity: 0.75;
  transform: scaleY(0.06);
  animation: bounce ease-in-out infinite alternate;
}

.live .bar {
  animation: none;
}

.paused .bar {
  animation-play-state: paused;
}

@keyframes bounce {
  from { transform: scaleY(0.08); }
  to { transform: scaleY(var(--peak)); }
}

@media (prefers-reduced-motion: reduce) {
  .bar { animation: none; transform: scaleY(0.35); }
}
</style>
