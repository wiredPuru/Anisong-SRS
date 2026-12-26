<script setup lang="ts">
import type { PartyCensorBox } from "~/composables/usePartyHost";

// Redrawn from a tiny copy of the picture rather than with backdrop-filter,
// which let sharp edges of a title show through on a high-density screen.
const props = defineProps<{ source: HTMLVideoElement | null; box: Omit<PartyCensorBox, "kind">; blur: number }>();

const canvas = ref<HTMLCanvasElement | null>(null);
// A power of two, so the copy halves down to the final size exactly.
const WORK_SCALE = 16;
let work: CanvasRenderingContext2D | null = null;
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
  // Shrinking straight to a few pixels only samples the picture, so a moving logo
  // would flicker. Halving a larger copy averages all of it.
  work ??= document.createElement("canvas").getContext("2d", { alpha: false });
  if (!work) return;
  let width = cols * WORK_SCALE;
  let height = rows * WORK_SCALE;
  if (work.canvas.width !== width || work.canvas.height !== height) {
    work.canvas.width = width;
    work.canvas.height = height;
  }
  work.drawImage(source, box.x * videoWidth, box.y * videoHeight, box.w * videoWidth, box.h * videoHeight, 0, 0, width, height);
  for (; width > cols * 2; width /= 2, height /= 2) work.drawImage(work.canvas, 0, 0, width, height, 0, 0, width / 2, height / 2);
  ctx.drawImage(work.canvas, 0, 0, width, height, 0, 0, cols, rows);
}

function loop() {
  draw();
  frame = requestAnimationFrame(loop);
}
onMounted(loop);
onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <canvas ref="canvas" class="censor-area" :class="{ whole: isWholePicture(box) }" :style="{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }" aria-hidden="true" />
</template>

<style scoped>
.censor-area {
  position: absolute;
  border-radius: 1vmin;
  pointer-events: none;
}

.censor-area.whole {
  border-radius: 0;
}
</style>
