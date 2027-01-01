<script setup lang="ts">
/** One burst from the middle of whatever holds it, `at` milliseconds after it appears. */
defineProps<{ at: number }>();

const COLORS = ["--star", "--mark-anime", "--mark-slot", "--mark-artist", "--mark-choice", "--mark-song"];
const PIECES = 110;
const between = (from: number, to: number) => from + Math.random() * (to - from);

const pieces = Array.from({ length: PIECES }, (_, i) => {
  const across = between(-46, 46);
  return {
    "--color": `var(${COLORS[i % COLORS.length]})`,
    "--x": `calc(${across.toFixed(1)} * var(--u))`,
    "--drift": `calc(${(across * between(1.05, 1.3)).toFixed(1)} * var(--u))`,
    "--up": `calc(${between(-16, 4).toFixed(1)} * var(--u))`,
    "--turn": `${Math.round(between(-900, 900))}deg`,
    "--late": `${Math.round(between(0, 160))}ms`,
    "--time": `${Math.round(between(2400, 4200))}ms`,
  };
});
</script>

<template>
  <span class="confetti" aria-hidden="true" :style="{ '--at': `${at}ms` }">
    <i v-for="(piece, i) in pieces" :key="i" class="piece" :style="piece" />
  </span>
</template>

<style scoped>
.confetti {
  position: absolute;
  top: 50%;
  left: 50%;
  pointer-events: none;
}

/* Unseen except while flying, so the saved picture has none. */
.piece {
  position: absolute;
  width: calc(0.8 * var(--u));
  height: calc(1.3 * var(--u));
  border-radius: 2px;
  background: var(--color);
  opacity: 0;
  animation: fly var(--time) calc(var(--at) + var(--late));
}

.piece:nth-child(3n) {
  width: calc(0.9 * var(--u));
  height: calc(0.9 * var(--u));
  border-radius: 50%;
}

@keyframes fly {
  0% {
    opacity: 1;
    transform: none;
    animation-timing-function: cubic-bezier(0.1, 0.8, 0.4, 1);
  }

  25% {
    opacity: 1;
    transform: translate(var(--x), var(--up)) rotate(calc(var(--turn) * 0.4));
    animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.7);
  }

  85% {
    opacity: 1;
  }

  100% {
    opacity: 0;
    transform: translate(var(--drift), calc(52 * var(--u))) rotate(var(--turn));
  }
}

@media (prefers-reduced-motion: reduce) {
  .confetti {
    display: none;
  }
}
</style>
