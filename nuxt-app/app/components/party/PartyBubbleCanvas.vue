<script setup lang="ts">
import { BUBBLE_SLIDERS, type PartyBubbles } from "~/utils/partyOptions";

const props = defineProps<{ source: HTMLVideoElement | null; seed: string; look: PartyBubbles; cleared: number; playing: boolean }>();

// Few, small and quick, so only scraps of the picture show at any moment.
const BUBBLE_COUNT = 7;
// Every bubble the host could ask for, so changing how many never moves the rest.
const MAX_BUBBLES = Math.ceil((BUBBLE_COUNT * BUBBLE_SLIDERS.find(({ id }) => id === "count")!.max) / 100);
/** How far a full pulse swells and shrinks a circle. */
const PULSE_SWING = 0.6;
const canvas = ref<HTMLCanvasElement | null>(null);
let frame = 0;

interface Bubble {
  x: number;
  radius: number;
  speed: number;
  offset: number;
  sway: number;
}

// Fixed per song, so a re-render never reshuffles the bubbles.
function makeBubbles(seed: string): Bubble[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const random = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  return Array.from({ length: MAX_BUBBLES }, () => ({
    x: 0.05 + random() * 0.9,
    radius: 0.025 + random() * 0.025,
    speed: 0.12 + random() * 0.12,
    offset: random(),
    sway: random() * Math.PI * 2,
  }));
}

let bubbles = makeBubbles(props.seed);
watch(() => props.seed, (seed) => {
  bubbles = makeBubbles(seed);
});

// Added up frame by frame: speeding up mid-song must not make the bubbles jump.
let fallen = 0;
// Song time only: bubbles drifting over a picture stopped by a buzz or a pause
// would uncover more and more of it.
let seconds = 0;
let lastFrame = 0;

function draw(now: number) {
  frame = requestAnimationFrame(draw);
  const step = props.playing ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
  seconds += step;
  fallen += step * (props.look.speed / 100);
  lastFrame = now;
  const target = canvas.value;
  const source = props.source;
  const ctx = target?.getContext("2d");
  if (!target || !source || !ctx) return;
  const sourceW = source.videoWidth;
  const sourceH = source.videoHeight;
  if (!sourceW || !sourceH) return;

  const width = target.clientWidth;
  const height = target.clientHeight;
  if (target.width !== width || target.height !== height) {
    target.width = width;
    target.height = height;
  }
  ctx.clearRect(0, 0, width, height);

  // object-fit: contain, the same framing as the plain picture.
  const scale = Math.min(width / sourceW, height / sourceH);
  const drawW = sourceW * scale;
  const drawH = sourceH * scale;
  const x = (width - drawW) / 2;
  const y = (height - drawH) / 2;
  const base = Math.min(width, height);

  // The whole picture comes through as the effect clears.
  if (props.cleared > 0) {
    ctx.globalAlpha = props.cleared;
    ctx.drawImage(source, x, y, drawW, drawH);
    ctx.globalAlpha = 1;
  }

  const swing = (PULSE_SWING * props.look.pulse) / 100;
  for (const bubble of bubbles.slice(0, Math.max(1, Math.round((BUBBLE_COUNT * props.look.count) / 100)))) {
    const usual = (bubble.radius * base * props.look.size) / 100;
    const radius = usual * (1 + swing * Math.sin(seconds * 3 + bubble.sway));
    // From just above the picture to just below it, at its largest.
    const reach = usual * (1 + swing);
    const cy = ((bubble.offset + fallen * bubble.speed) % 1) * (height + reach * 2) - reach;
    const cx = bubble.x * width + Math.sin(seconds * 0.8 + bubble.sway) * radius * 0.6;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(source, x, y, drawW, drawH);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(2, radius * 0.06);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 * (1 - props.cleared)})`;
    ctx.stroke();
  }
}

onMounted(() => {
  frame = requestAnimationFrame(draw);
});
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <canvas ref="canvas" class="bubble-canvas" aria-hidden="true" />
</template>

<style scoped>
.bubble-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
</style>
