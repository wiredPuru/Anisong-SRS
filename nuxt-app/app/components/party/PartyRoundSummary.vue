<script setup lang="ts">
import type { PartySummary } from "~/composables/usePartyDisplay";
import { finaleTimes } from "~/utils/partyFinale";

const props = defineProps<{ summary: PartySummary; sample?: boolean }>();

const finale = computed(() => finaleTimes(props.summary.standings));
const isWinner = (rank: number) => rank === 1 && finale.value.winnerAt !== null;
/** A full room goes side by side under the winner, so the names stay readable from the back. */
const crowded = computed(() => props.summary.standings.length > 10);
const size = computed(() => {
  const { standings } = props.summary;
  const winners = standings.filter((row) => isWinner(row.rank)).length;
  const others = standings.length - winners;
  return Math.min(5.4, 35 / (1.6 * winners + (crowded.value ? Math.ceil(others / 2) : others)));
});
const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;
</script>

<template>
  <section class="summary" :class="{ sample }" aria-labelledby="summary-title">
    <PartyLayoutFrame piece="thanks">
      <header class="summary-head">
        <MascotKai pose="cheer" size="companion" />
        <div>
          <h2 id="summary-title" class="kai-banner kai-banner-pass summary-title">Thanks for playing!</h2>
          <p v-if="summary.played" class="summary-count">{{ plural(summary.played, "song") }} played</p>
        </div>
      </header>
    </PartyLayoutFrame>

    <PartyLayoutFrame v-if="summary.standings.length" piece="finale">
      <ol class="board" :class="{ crowded }" aria-label="Final scores" :style="{ '--row': size }">
        <li v-for="(player, i) in summary.standings" :key="player.id" class="place" :class="[`rank-${player.rank}`, { winner: isWinner(player.rank) }]" :style="{ '--at': `${finale.at[player.rank]}ms` }">
          <span class="landing">
            <span class="rank"><PartyIcon v-if="isWinner(player.rank)" name="cupStar" /><template v-else>{{ player.rank }}</template></span>
            <span class="name">{{ player.name }}</span>
            <span v-if="player.allTime" class="all-time">{{ plural(player.allTime.points, "point") }} in {{ plural(player.allTime.sessions, "game") }}</span>
            <strong class="score">{{ player.score }}</strong>
          </span>
          <PartyConfetti v-if="i === 0 && finale.winnerAt !== null && !sample" :at="finale.winnerAt" />
        </li>
      </ol>
    </PartyLayoutFrame>

    <PartyLayoutFrame v-if="summary.stats.length" piece="funTicker">
      <PartyFunTicker :stats="summary.stats" :after="sample ? 0 : finale.done + 900" />
    </PartyLayoutFrame>
  </section>
</template>

<style scoped>
.summary {
  /* One unit for every size here, so the screen keeps its shape on any display. */
  --u: min(1vw, 1.78vh);
  position: absolute;
  inset: 0;
  /* The clip stays visible behind; only a light wash keeps the text readable. */
  background: color-mix(in srgb, var(--bg) 40%, transparent);
  overflow: hidden;
  animation: summary-in 300ms ease-out;
}

/* Samples float over the game while arranging, so the backdrop stays clear. */
.summary.sample {
  background: transparent;
  pointer-events: none;
}

.summary.sample,
.summary.sample :deep(*) {
  animation: none;
}

.summary-head {
  display: flex;
  align-items: center;
  gap: calc(1.2 * var(--u));
}

.summary-title {
  margin: 0;
  font-size: calc(2.6 * var(--u));
  white-space: nowrap;
}

.summary-count {
  width: fit-content;
  margin: calc(0.5 * var(--u)) auto 0;
  padding: calc(0.2 * var(--u)) calc(1.2 * var(--u));
  border: 2px solid var(--outline);
  border-radius: var(--radius-pill);
  background: var(--surface);
  font-size: calc(1.2 * var(--u));
  font-weight: 700;
}

.board {
  /* A row's height; everything in it follows. */
  --h: calc(var(--row) * var(--u));
  width: calc(78 * var(--u));
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: calc(0.1 * var(--h));
  margin: 0;
  padding: 0;
  list-style: none;
}

.board.crowded {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: calc(0.8 * var(--u));
}

/* The empty place waits on the board; its player lands in it. */
.place {
  --tint: var(--surface);
  position: relative;
  height: calc(0.9 * var(--h));
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--surface) 45%, transparent);
}

.winner {
  --tint: color-mix(in srgb, var(--star) 45%, var(--surface));
  z-index: 1;
  grid-column: 1 / -1;
  height: calc(1.5 * var(--h));
}

.landing {
  box-sizing: border-box;
  height: 100%;
  display: flex;
  align-items: center;
  gap: calc(0.35 * var(--h));
  padding: 0 calc(0.4 * var(--h));
  border: 3px solid var(--outline);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--tint) 88%, transparent);
  font-size: calc(0.48 * var(--h));
  animation: land 450ms cubic-bezier(0.2, 1.3, 0.5, 1) var(--at) backwards;
}

.winner .landing {
  font-size: calc(0.78 * var(--h));
  animation: win 800ms cubic-bezier(0.2, 1.4, 0.4, 1) var(--at) backwards;
}

.rank {
  flex: none;
  min-width: 1.5em;
  color: var(--muted);
  font-family: var(--font-display);
  text-align: center;
}

.winner .rank {
  min-width: 0;
  padding: 0.2em;
  border-radius: 50%;
  background: var(--mark-ground);
  color: var(--medal-gold);
  line-height: 0;
}

.rank-2:not(.winner) .rank,
.rank-3:not(.winner) .rank {
  color: var(--accent);
}

.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.all-time {
  flex: none;
  color: var(--muted);
  font-size: max(0.6em, calc(1 * var(--u)));
}

.winner .all-time {
  color: var(--text);
  font-size: max(0.4em, calc(1 * var(--u)));
}

.score {
  flex: none;
  min-width: 2.2em;
  font-family: var(--font-display);
  text-align: right;
}

@keyframes summary-in {
  from {
    opacity: 0;
  }
}

@keyframes land {
  from {
    opacity: 0;
    transform: translateX(-12%);
  }
}

@keyframes win {
  from {
    opacity: 0;
    transform: scale(1.35);
  }
}

@media (prefers-reduced-motion: reduce) {
  .summary,
  .landing,
  .winner .landing {
    animation: none;
  }
}
</style>
