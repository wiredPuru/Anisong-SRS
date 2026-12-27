<script setup lang="ts">
import type { PartyScorePop } from "~/composables/usePartySettledScores";
import { popSlotCell } from "~/utils/partyPopSlots";
import { signedPoints } from "~/utils/partyRoundPoints";

defineProps<{ pops: PartyScorePop[] }>();

// Each pop has a place of its own (see partyPopSlots), so several at once never
// overlap; the seeded nudge and tilt stay small enough to keep it that way.
function place({ key, slot }: PartyScorePop): Record<string, string> {
  const seed = (n: number) => {
    const x = Math.sin((key + 1) * 12.9898 + n * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const { row, column } = popSlotCell(slot);
  return {
    left: `${20 + column * 40 + seed(1) * 3}%`,
    top: `${5 + row * 9}%`,
    "--tilt": `${(seed(2) - 0.5) * 4}deg`,
  };
}
</script>

<template>
  <div class="score-pops" aria-live="polite">
    <p v-for="pop in pops" :key="pop.key" class="kai-banner score-pop" :class="pop.points < 0 ? 'kai-banner-fail' : 'kai-banner-pass'" :style="place(pop)">
      <span class="score-pop-line">
        <span class="score-pop-points" :class="{ minus: pop.points < 0 }">{{ signedPoints(pop.points) }}</span>
        <span class="score-pop-name">{{ pop.name }}</span>
      </span>
      <PartyMarkTags v-if="pop.marks.length" class="score-pop-marks" :marks="pop.marks" labelled />
    </p>
  </div>
</template>

<style scoped>
.score-pops {
  position: absolute;
  inset: 0;
  z-index: var(--z-chrome);
  overflow: hidden;
  pointer-events: none;
}

.score-pop {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  max-width: 38%;
  box-sizing: border-box;
  margin: 0;
  padding: 0.18em 0.75em 0.22em;
  font-size: clamp(16px, 2.2vw, 3.6vh);
  line-height: 1.15;
  text-transform: none;
  white-space: nowrap;
  animation: score-pop 2600ms ease-out both;
}

.score-pop-line {
  max-width: 100%;
  display: flex;
  align-items: baseline;
  gap: 0.4em;
}

/* One line, so a pop never grows past its row. */
.score-pop-marks {
  flex-wrap: nowrap;
  margin-bottom: 0.15em;
  font-family: var(--font-sans);
  font-size: 0.5em;
}

.score-pop-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 0.7em;
  line-height: 1.25;
}

@keyframes score-pop {
  0% {
    opacity: 0;
    transform: scale(0.3) rotate(var(--tilt));
  }
  14% {
    opacity: 1;
    transform: scale(1.08) rotate(var(--tilt));
  }
  26% {
    transform: scale(1) rotate(var(--tilt));
  }
  70% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translateY(-2vh) scale(1) rotate(var(--tilt));
  }
}

@media (prefers-reduced-motion: reduce) {
  .score-pop {
    animation: score-pop-fade 2600ms linear both;
  }

  @keyframes score-pop-fade {
    0%, 80% { opacity: 1; }
    100% { opacity: 0; }
  }
}
</style>
