<script setup lang="ts">
import { playerHue } from "~/utils/partyLootWalk";

/** One player in the looting box; whoever places it sets where it stands. */
const { id } = defineProps<{ id: number; name: string; me?: boolean; away?: boolean }>();
</script>

<template>
  <div class="walker" :class="{ me, away }" :style="{ '--hue': playerHue(id) }">
    <span class="body" aria-hidden="true" />
    <span class="name">{{ name }}</span>
  </div>
</template>

<style scoped>
.walker {
  --skin: oklch(0.8 0.13 var(--hue));
  --edge: oklch(0.38 0.09 var(--hue));
  position: absolute;
  width: 0;
  height: 0;
}

.body {
  position: absolute;
  left: -24px;
  top: -24px;
  width: 48px;
  height: 48px;
  border: 4px solid var(--edge);
  border-radius: 50%;
  background:
    radial-gradient(circle at 34% 46%, var(--edge) 0 4px, transparent 5px),
    radial-gradient(circle at 66% 46%, var(--edge) 0 4px, transparent 5px),
    var(--skin);
}

.body::before,
.body::after {
  content: "";
  position: absolute;
  z-index: -1;
  top: -22px;
  width: 13px;
  height: 26px;
  border: 4px solid var(--edge);
  border-radius: 50%;
  background: var(--skin);
}

.body::before {
  left: 1px;
  rotate: -14deg;
}

.body::after {
  right: 1px;
  rotate: 14deg;
}

.name {
  position: absolute;
  top: 30px;
  left: 0;
  max-width: 180px;
  padding: 1px 9px;
  overflow: hidden;
  border-radius: var(--radius-pill);
  background: var(--surface-sunken);
  color: var(--text);
  font-size: 17px;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
  translate: -50% 0;
}

.me .name {
  background: var(--skin);
  color: var(--edge);
}

.away {
  opacity: 0.45;
}
</style>
