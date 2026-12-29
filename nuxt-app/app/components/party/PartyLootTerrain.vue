<script setup lang="ts">
import type { LootTerrain } from "#shared/lootTerrain";

/** The looting box's rivers, bridges, ponds and rocks, in the box's own units. */
const { terrain } = defineProps<{ terrain: LootTerrain }>();

const PLANK = 26;
const dots = useId();
/** Where trees grow, what stands in the way is one; elsewhere it is a rock. */
const wooded = computed(() => terrain.theme === "meadow" || terrain.theme === "snow");
const rivers = computed(() => terrain.rivers.map(({ width, points }) => ({ width, path: `M${points.map((point) => point.join(" ")).join("L")}` })));
const ponds = computed(() => terrain.obstacles.filter(({ kind }) => kind === "pond"));
const rocks = computed(() => terrain.obstacles.filter(({ kind }) => kind === "rocks"));
const planks = (length: number) => Array.from({ length: Math.floor(length / PLANK) - 1 }, (_, n) => -length / 2 + (n + 1) * PLANK);
</script>

<template>
  <svg class="terrain" :class="terrain.theme" :viewBox="`0 0 ${terrain.size} ${terrain.size}`" aria-hidden="true">
    <pattern :id="dots" width="90" height="90" patternUnits="userSpaceOnUse"><circle class="dot" cx="45" cy="45" r="4" /></pattern>
    <rect class="floor" width="100%" height="100%" />
    <rect width="100%" height="100%" :fill="`url(#${dots})`" />
    <!-- Every bank before any water, so rivers that meet run into each other. -->
    <path v-for="(river, n) in rivers" :key="`bank-${n}`" class="bank" :d="river.path" :stroke-width="river.width + 28" />
    <circle v-for="(pond, n) in ponds" :key="`shore-${n}`" class="shore" :cx="pond.x" :cy="pond.y" :r="pond.r + 14" />
    <path v-for="(river, n) in rivers" :key="`water-${n}`" class="water" :d="river.path" :stroke-width="river.width" />
    <path v-for="(river, n) in rivers" :key="`ripple-${n}`" class="ripple" :d="river.path" />
    <g v-for="(pond, n) in ponds" :key="`pond-${n}`">
      <circle class="pond" :cx="pond.x" :cy="pond.y" :r="pond.r" />
      <circle class="shine" :cx="pond.x" :cy="pond.y" :r="pond.r * 0.6" />
    </g>
    <g v-for="(rock, n) in rocks" :key="`rock-${n}`" :transform="`translate(${rock.x} ${rock.y}) rotate(${(n * 67) % 360}) scale(${rock.r / 100})`">
      <template v-if="wooded">
        <circle class="leaves" r="100" />
        <circle class="leaves light" cx="-14" cy="-16" r="64" />
        <circle class="leaves lighter" cx="-24" cy="-28" r="30" />
      </template>
      <template v-else>
        <path class="rock" d="M-96 12L-70 -58L-12 -96L58 -76L98 -8L74 62L10 98L-62 74Z" />
        <path class="facet" d="M-70 -58L-12 -96L58 -76L20 -24L-36 -18Z" />
      </template>
    </g>
    <g v-for="(bridge, n) in terrain.bridges" :key="`bridge-${n}`" :transform="`translate(${bridge.x} ${bridge.y}) rotate(${bridge.angle})`">
      <rect class="deck" :x="-bridge.length / 2" :y="-bridge.width / 2" :width="bridge.length" :height="bridge.width" />
      <line v-for="x in planks(bridge.length)" :key="x" class="plank" :x1="x" :x2="x" :y1="-bridge.width / 2" :y2="bridge.width / 2" />
      <line v-for="side in [-1, 1]" :key="side" class="rail" :x1="-bridge.length / 2" :x2="bridge.length / 2" :y1="(side * bridge.width) / 2" :y2="(side * bridge.width) / 2" />
    </g>
  </svg>
</template>

<style scoped>
.terrain {
  --water: oklch(0.56 0.12 240);
  --water-light: oklch(0.68 0.1 230);
  --bank: oklch(0.48 0.05 80);
  --stone: oklch(0.55 0.015 260);
  --stone-light: oklch(0.67 0.015 260);
  --wood: oklch(0.68 0.09 65);
  --wood-dark: oklch(0.42 0.07 55);
  --floor: oklch(0.34 0.03 270);
  --leaf: oklch(0.42 0.1 150);
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: 40px;
  pointer-events: none;
}

.meadow {
  --floor: oklch(0.45 0.075 145);
  --bank: oklch(0.6 0.08 95);
}

.desert {
  --floor: oklch(0.58 0.075 78);
  --water: oklch(0.6 0.1 200);
  --water-light: oklch(0.75 0.08 195);
  --bank: oklch(0.47 0.09 135);
  --stone: oklch(0.5 0.08 50);
  --stone-light: oklch(0.64 0.09 55);
  --wood: oklch(0.8 0.07 80);
}

.snow {
  --floor: oklch(0.74 0.02 240);
  --water: oklch(0.55 0.1 245);
  --water-light: oklch(0.86 0.04 225);
  --bank: oklch(0.93 0.01 230);
  --leaf: oklch(0.44 0.06 185);
}

.volcano {
  --floor: oklch(0.29 0.025 30);
  --water: oklch(0.64 0.2 42);
  --water-light: oklch(0.85 0.16 85);
  --bank: oklch(0.2 0.03 30);
  --stone: oklch(0.42 0.02 30);
  --stone-light: oklch(0.52 0.03 35);
  --wood: oklch(0.72 0.03 60);
}

.floor {
  fill: var(--floor);
}

.dot {
  fill: color-mix(in oklch, var(--floor), white 18%);
}

.leaves {
  fill: var(--leaf);
}

.light {
  fill: color-mix(in oklch, var(--leaf), white 14%);
}

.lighter {
  fill: color-mix(in oklch, var(--leaf), white 28%);
}

.bank,
.water,
.ripple {
  fill: none;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.bank {
  stroke: var(--bank);
}

.water {
  stroke: var(--water);
}

.ripple {
  stroke: var(--water-light);
  stroke-width: 7;
  stroke-dasharray: 70 130;
  stroke-linecap: round;
}

.shore {
  fill: var(--bank);
}

.pond {
  fill: var(--water);
}

.shine {
  fill: none;
  stroke: var(--water-light);
  stroke-width: 7;
  stroke-dasharray: 60 90;
  stroke-linecap: round;
}

.rock {
  fill: var(--stone);
  stroke: var(--wood-dark);
  stroke-width: 6;
  stroke-linejoin: round;
}

.facet {
  fill: var(--stone-light);
}

.deck {
  fill: var(--wood);
}

.plank {
  stroke: var(--wood-dark);
  stroke-width: 4;
}

.rail {
  stroke: var(--wood-dark);
  stroke-width: 14;
  stroke-linecap: round;
}
</style>
