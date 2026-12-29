<script setup lang="ts">
import "~/assets/css/xmas-sky.css";
import { SNOWFLAKES, snowflakeStyle } from "~/utils/snowflakes";

const { id } = useAppTheme();
const flakes = SNOWFLAKES.slice(0, 50);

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
    <i v-for="(flake, index) in flakes" :key="index" class="xmas-flake" :style="snowflakeStyle(flake)" />
  </div>
</template>

<style scoped>
/* Over the page's ground and under everything on it, so snow never crosses text in a panel. */
.app-sky {
  position: fixed;
  left: var(--rail-width);
  z-index: -1;
}

/* The server draws the default theme; a saved Midnight must not flash snow. */
:root[data-theme="midnight"] .app-sky {
  display: none;
}

/* Strung along the bottom of the page's top bar. */
.app-sky .xmas-lights {
  top: calc(var(--header-height) - 5px);
  height: 26px;
}

/* On a phone the top bar scrolls away and varies in height. */
@media (max-width: 820px) {
  .app-sky .xmas-lights {
    display: none;
  }
}
</style>
