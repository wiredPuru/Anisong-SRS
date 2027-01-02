<script setup lang="ts">
import type { PartySummary } from "~/composables/usePartyDisplay";
import { finaleTimes, winnerSize } from "~/utils/partyFinale";

const props = defineProps<{ summary: PartySummary; sample?: boolean }>();

const ROW = 2.65;
const ROWS_TALL = 24;

const finale = computed(() => finaleTimes(props.summary.standings));
const isWinner = (rank: number) => rank === 1 && finale.value.winnerAt !== null;
const winners = computed(() => props.summary.standings.filter((row) => isWinner(row.rank)));
const others = computed(() => props.summary.standings.filter((row) => !isWinner(row.rank)));
/** A full room goes side by side under the winner, so the picture keeps the rest of the screen. */
const crowded = computed(() => others.value.length > 9);
const rows = computed(() => Math.max(1, crowded.value ? Math.ceil(others.value.length / 2) : others.value.length));
const sizes = computed(() => ({
  "--rows": rows.value,
  "--row": Math.min(ROW, ROWS_TALL / rows.value),
  "--win": winnerSize(winners.value.map((row) => row.name)),
}));
const landsAt = (rank: number) => ({ "--at": `${finale.value.at[rank]}ms` });
const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;
type Standing = PartySummary["standings"][number];
const allTimeLine = ({ allTime }: Standing) => (allTime ? `${plural(allTime.points, "point")} in ${plural(allTime.sessions, "game")}` : "");
</script>

<template>
  <section class="summary" :class="{ sample }" aria-labelledby="summary-title">
    <PartyLayoutFrame piece="finalScores">
      <div class="scores" :style="sizes">
        <h2 id="summary-title" class="thanks">Thanks for playing! <small v-if="summary.played">{{ plural(summary.played, "song") }}</small></h2>
        <ol v-if="winners.length" class="winners" aria-label="Winner">
          <li v-for="player in winners" :key="player.id" class="winner" :style="landsAt(player.rank)">
            <PartyIcon class="cup" name="cupStar" />
            <span class="winner-name">{{ player.name }}</span>
            <strong class="winner-score">{{ player.score }}</strong>
            <span v-if="player.allTime" class="all-time">{{ allTimeLine(player) }}</span>
          </li>
        </ol>
        <ol v-if="others.length" class="others" :class="{ crowded }" aria-label="Final scores">
          <li v-for="(player, i) in others" :key="player.id" class="other" :class="{ second: crowded && i >= rows }" :style="landsAt(player.rank)">
            <span class="rank">{{ player.rank }}</span>
            <span class="name">{{ player.name }}</span>
            <strong class="score">{{ player.score }}</strong>
            <span v-if="!crowded" class="all-time">{{ allTimeLine(player) }}</span>
          </li>
        </ol>
      </div>
    </PartyLayoutFrame>

    <PartyLayoutFrame v-if="summary.stats.length" piece="credits">
      <PartyCredits :stats="summary.stats" :after="sample ? 0 : finale.done + 900" />
    </PartyLayoutFrame>

    <PartyConfetti v-if="finale.winnerAt !== null && !sample" :at="finale.winnerAt" />
  </section>
</template>

<style scoped>
.summary {
  /* One unit for every size here, so the screen keeps its shape on any display. */
  --u: min(1vw, 1.78vh);
  /* Over the clip itself, so the same in every theme. */
  --finale-text: #fff;
  --finale-gold: #ffd766;
  --finale-winner: #ffe9a8;
  --finale-shade: 8 10 26;
  --finale-shadow: 0 0.1em 0.18em rgb(0 0 0 / 0.9), 0 0 0.7em rgb(0 0 0 / 0.75);
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, rgb(var(--finale-shade) / 0.55), transparent 32%, transparent 68%, rgb(var(--finale-shade) / 0.62));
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

.scores {
  color: var(--finale-text);
  text-shadow: var(--finale-shadow);
}

.thanks {
  margin: 0;
  font-family: var(--font-display);
  font-size: calc(1.6 * var(--u));
  white-space: nowrap;
}

.thanks small {
  margin-left: 0.5em;
  font-family: var(--font-sans);
  font-size: 0.75em;
}

.winners,
.others {
  margin: 0;
  padding: 0;
  list-style: none;
}

.winner {
  display: flex;
  align-items: center;
  gap: 0.2em;
  font-size: calc(var(--win) * var(--u));
  line-height: 1.2;
  animation: win 800ms cubic-bezier(0.2, 1.4, 0.4, 1) var(--at) backwards;
  transform-origin: left;
}

.cup {
  flex: none;
  color: var(--finale-gold);
  font-size: 0.7em;
  filter: drop-shadow(0 0.04em 0.08em rgb(0 0 0 / 0.9));
}

.winner-name {
  max-width: calc(60 * var(--u));
  overflow: hidden;
  /* Keeps the shadow and tall letters inside the cut. */
  padding: 0 0.1em;
  color: var(--finale-winner);
  font-family: var(--font-display);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.winner-score {
  font-family: var(--font-display);
  font-size: 0.5em;
}

.winner .all-time {
  margin-left: calc(0.5 * var(--u));
}

.others {
  display: grid;
  grid-template-columns: auto fit-content(calc(24 * var(--u))) auto auto;
  grid-template-rows: repeat(var(--rows), calc(var(--row) * var(--u)));
  grid-auto-flow: column;
  justify-content: start;
  column-gap: calc(1.1 * var(--u));
  font-size: calc(0.66 * var(--row) * var(--u));
}

.others.crowded {
  grid-template-columns: repeat(2, auto fit-content(calc(20 * var(--u))) auto);
}

.other {
  grid-column: span 4;
  display: grid;
  grid-template-columns: subgrid;
  align-items: baseline;
  animation: land 450ms cubic-bezier(0.2, 1.3, 0.5, 1) var(--at) backwards;
}

.crowded .other {
  grid-column: span 3;
}

.second {
  padding-left: calc(1.4 * var(--u));
}

.rank {
  color: var(--finale-gold);
  font-family: var(--font-display);
  font-size: 0.8em;
}

.name {
  min-width: 0;
  overflow: hidden;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.score {
  font-family: var(--font-display);
  text-align: right;
}

.all-time {
  font-size: calc(1.05 * var(--u));
  white-space: nowrap;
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
  .other,
  .winner {
    animation: none;
  }
}
</style>
