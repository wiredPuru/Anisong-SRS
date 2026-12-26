<script setup lang="ts">
import type { PartyCensorBox } from "~/composables/usePartyHost";

// Redrawn from a tiny copy of the picture rather than with backdrop-filter,
// which let sharp edges of a title show through on a high-density screen.
const props = defineProps<{ source: HTMLVideoElement | null; box: Omit<PartyCensorBox, "kind">; blur: number }>();

const canvas = ref<HTMLCanvasElement | null>(null);
let frame = 0;

function draw() {
  const target = canvas.value;
  // Opaque, so an area with no picture yet is black rather than see-through.
  const ctx = target?.getContext("2d", { alpha: false });
  const source = props.source;
  if (!target || !ctx || !source || source.readyState < 2 || !source.videoWidth) return;
  const { videoWidth, videoHeight } = source;
  const { box } = props;
  const { cols, rows } = censorAreaCells(box, videoWidth / videoHeight, props.blur);
  if (target.width !== cols || target.height !== rows) {
    target.width = cols;
    target.height = rows;
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, box.x * videoWidth, box.y * videoHeight, box.w * videoWidth, box.h * videoHeight, 0, 0, cols, rows);
}

function loop() {
  draw();
  frame = requestAnimationFrame(loop);
}
onMounted(loop);
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <canvas ref="canvas" class="censor-area" :style="{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }" aria-hidden="true" />
</template>

<style scoped>
.censor-area {
  position: absolute;
  border-radius: 1vmin;
  pointer-events: none;
}
</style>
