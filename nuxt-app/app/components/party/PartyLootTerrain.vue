<script setup lang="ts">
import type { LootTerrain } from "#shared/lootTerrain";

/** The looting box's rivers, bridges, ponds and rocks, in the box's own units. */
const { terrain } = defineProps<{ terrain: LootTerrain }>();

const PLANK = 26;
const rivers = computed(() => terrain.rivers.map(({ width, points }) => ({ width, path: `M${points.map((point) => point.join(" ")).join("L")}` })));
const ponds = computed(() => terrain.obstacles.filter(({ kind }) => kind === "pond"));
const rocks = computed(() => terrain.obstacles.filter(({ kind }) => kind === "rocks"));
const planks = (length: number) => Array.from({ length: Math.floor(length / PLANK) - 1 }, (_, n) => -length / 2 + (n + 1) * PLANK);
</script>

<template>
  <svg class="terrain" :viewBox="`0 0 ${terrain.size} ${terrain.size}`" aria-hidden="true">
    <!-- Every bank before any water, so rivers that meet run into each other. -->
    <path v-for="(river, n) in rivers" :key="`bank-${n}`" class="bank" :d="river.path" :stroke-width="river.width + 28" />
    <path v-for="(river, n) in rivers" :key="`water-${n}`" class="water" :d="river.path" :stroke-width="river.width" />
    <path v-for="(river, n) in rivers" :key="`ripple-${n}`" class="ripple" :d="river.path" />
    <g v-for="(pond, n) in ponds" :key="`pond-${n}`">
      <circle class="pond" :cx="pond.x" :cy="pond.y" :r="pond.r" />
      <circle class="shine" :cx="pond.x" :cy="pond.y" :r="pond.r * 0.6" />
    </g>
    <g v-for="(rock, n) in rocks" :key="`rock-${n}`" :transform="`translate(${rock.x} ${rock.y}) rotate(${(n * 67) % 360}) scale(${rock.r / 100})`">
      <path class="rock" d="M-96 12L-70 -58L-12 -96L58 -76L98 -8L74 62L10 98L-62 74Z" />
      <path class="facet" d="M-70 -58L-12 -96L58 -76L20 -24L-36 -18Z" />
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
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: 40px;
  pointer-events: none;
}

.bank,
.water,
.ripple {
  fill: none;
  stroke-linejoin: round;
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

.pond {
  fill: var(--water);
  stroke: var(--bank);
  stroke-width: 14;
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
