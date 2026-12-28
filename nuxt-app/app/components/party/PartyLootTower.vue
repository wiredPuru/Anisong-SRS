<script setup lang="ts">
/** A tower in the looting box; whoever places it sets where it stands. */
defineProps<{ left: number; near?: boolean }>();
</script>

<template>
  <div class="tower" :class="{ near }">
    <span class="wall" aria-hidden="true">{{ left }}</span>
  </div>
</template>

<style scoped>
.tower {
  --stone: var(--accent);
  position: absolute;
  width: 0;
  height: 0;
  transform: translate(calc(var(--x) * 1px), calc(var(--y) * 1px));
}

.near {
  --stone: var(--tone-songs, var(--accent));
}

.wall {
  position: absolute;
  left: -52px;
  top: -104px;
  display: grid;
  place-items: center;
  width: 104px;
  height: 150px;
  border-radius: 6px 6px 14px 14px;
  background: var(--stone);
  color: var(--bg);
  font-size: 64px;
  font-weight: 700;
}

/* Battlements. */
.wall::before {
  content: "";
  position: absolute;
  left: -10px;
  bottom: calc(100% - 14px);
  width: 124px;
  height: 40px;
  background: var(--stone);
  clip-path: polygon(0 0, 20% 0, 20% 45%, 40% 45%, 40% 0, 60% 0, 60% 45%, 80% 45%, 80% 0, 100% 0, 100% 100%, 0 100%);
}

.near .wall {
  outline: 5px solid var(--text);
  outline-offset: 3px;
}
</style>
