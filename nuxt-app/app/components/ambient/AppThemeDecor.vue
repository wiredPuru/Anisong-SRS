<script setup lang="ts">
import "~/assets/css/xmas-sky.css";
import "~/assets/css/app-skies.css";
import { SNOWFLAKES, snowflakeStyle } from "~/utils/snowflakes";

const { id, snow } = useAppTheme();
const flakes = SNOWFLAKES.slice(0, 50);
// Fewer than snowflakes, since each is a shape the eye follows.
const falling = SNOWFLAKES.slice(0, 22);
const CROSSING = {
  halloween: [
    { top: "16%", size: "46px", pace: "34s", start: 0.2 },
    { top: "38%", size: "30px", pace: "46s", start: 0.65 },
    { top: "62%", size: "38px", pace: "40s", start: 0.45 },
    { top: "78%", size: "26px", pace: "52s", start: 0.9 },
  ],
  pastel: [
    { top: "14%", size: "210px", pace: "150s", start: 0.15 },
    { top: "44%", size: "150px", pace: "190s", start: 0.7 },
    { top: "74%", size: "250px", pace: "170s", start: 0.45 },
  ],
};

// Only where there is a gap under the top bar: a player or a card table starts
// right at it, and the lights would run into them.
const route = useRoute();
const hasLights = computed(() => {
  if (route.path === "/study") return !route.query.type;
  if (route.path === "/decks") return !route.query.id;
  return ["/", "/stats", "/settings"].includes(route.path);
});
</script>

<template>
  <div v-if="id === 'christmas'" class="xmas-sky app-sky" aria-hidden="true">
    <div v-if="hasLights" class="xmas-lights" />
    <template v-if="snow">
      <i v-for="(flake, index) in flakes" :key="index" class="xmas-flake" :style="snowflakeStyle(flake)" />
    </template>
  </div>
  <div v-else-if="id === 'halloween' || id === 'pastel'" class="theme-sky app-sky" :class="`${id}-sky`" aria-hidden="true">
    <div v-if="id === 'halloween'" class="sky-moon" />
    <i v-for="(item, index) in CROSSING[id]" :key="`c${index}`" class="sky-cross" :style="{ '--top': item.top, '--size': item.size, '--pace': item.pace, '--start': item.start }" />
    <i v-for="(leaf, index) in falling" :key="index" class="sky-fall" :style="snowflakeStyle(leaf)" />
    <div v-if="hasLights" class="sky-garland" />
  </div>
</template>

<style scoped>
/* Over the page's ground and under everything on it, so nothing drifting crosses text in a panel. */
.app-sky {
  position: fixed;
  left: var(--rail-width);
  z-index: -1;
}

/* The server draws the default theme; another saved one, or snow turned off, must not flash snow. */
:root:not([data-theme="christmas"]) .xmas-sky,
:root[data-snow="off"] .xmas-flake {
  display: none;
}

/* Strung along the bottom of the page's top bar. */
.app-sky :is(.xmas-lights, .sky-garland) {
  top: calc(var(--header-height) - 5px);
  height: 26px;
}

/* On a phone the top bar scrolls away and varies in height. */
@media (max-width: 820px) {
  .app-sky :is(.xmas-lights, .sky-garland) {
    display: none;
  }
}
</style>
