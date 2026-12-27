<script setup lang="ts">
import type { PartySummary } from "~/composables/usePartyDisplay";
import type { PartyIconName } from "~/utils/partyIcons";
import { splitPodium } from "~/utils/partyPodium";

const props = defineProps<{ summary: PartySummary; sample?: boolean }>();

const STAT_ICONS: Record<string, { icon: PartyIconName; color: string }> = {
  streak: { icon: "fire", color: "anime" },
  artist: { icon: "microphone3", color: "artist" },
  haul: { icon: "dollar", color: "song" },
  solo: { icon: "userHandUp", color: "slot" },
  "mark-anime": { icon: "tv", color: "anime" },
  "mark-slot": { icon: "hashtagSquare", color: "slot" },
  "mark-song": { icon: "musicNotes", color: "song" },
  "mark-artist": { icon: "headphonesRound", color: "artist" },
  wrong: { icon: "sirenRounded", color: "anime" },
  stumper: { icon: "maskSad", color: "slot" },
  crowd: { icon: "confetti", color: "choice" },
  anime: { icon: "clapperboardPlay", color: "choice" },
  decade: { icon: "calendar", color: "song" },
};
const statIcon = (id: string) => STAT_ICONS[id] ?? { icon: "cupStar" as const, color: "song" };
const board = computed(() => splitPodium(props.summary.standings));
</script>

<template>
  <section class="summary" :class="{ sample }" aria-labelledby="summary-title">
    <PartyLayoutFrame piece="thanks">
      <header class="summary-head">
        <MascotKai pose="cheer" size="companion" />
        <div>
          <h2 id="summary-title" class="kai-banner kai-banner-pass summary-title">Thanks for playing!</h2>
          <p v-if="summary.played" class="summary-count">{{ summary.played }} song{{ summary.played === 1 ? "" : "s" }} played</p>
        </div>
      </header>
    </PartyLayoutFrame>

    <PartyLayoutFrame v-if="board.podium.length" piece="podium">
      <ol class="podium" aria-label="Top players">
        <li v-for="(player, place) in board.podium" :key="player.id" class="step" :class="[`place-${place + 1}`, `rank-${player.rank}`]">
          <span class="step-medal"><PartyIcon name="medalRibbonStar" /></span>
          <span class="step-name">{{ player.name }}</span>
          <span class="step-block">
            <span class="step-rank">{{ player.rank }}</span>
            <span class="step-score">{{ player.score }} point{{ player.score === 1 ? "" : "s" }}</span>
          </span>
        </li>
      </ol>
    </PartyLayoutFrame>

    <PartyLayoutFrame v-if="board.rest.length" piece="leaderboard">
      <ol class="rest" :class="{ many: board.rest.length > 8 }" aria-label="Everyone else">
        <li v-for="player in board.rest" :key="player.id">
          <span class="rest-rank">{{ player.rank }}</span>
          <span class="rest-name">{{ player.name }}</span>
          <strong>{{ player.score }}</strong>
        </li>
      </ol>
    </PartyLayoutFrame>

    <PartyLayoutFrame v-if="summary.stats.length" piece="funStats">
      <ul class="stats" aria-label="Fun stats">
        <li v-for="stat in summary.stats" :key="stat.id" class="stat">
          <span class="stat-icon" :class="`tone-${statIcon(stat.id).color}`"><PartyIcon :name="statIcon(stat.id).icon" /></span>
          <span class="stat-text">
            <span class="stat-title">{{ stat.title }}</span>
            <strong class="stat-winner">{{ stat.winner }}</strong>
            <span class="stat-detail">{{ stat.detail }}</span>
          </span>
        </li>
      </ul>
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
  animation: none;
}

.summary-head {
  display: flex;
  align-items: center;
  gap: calc(1.2 * var(--u));
}

.summary-title {
  margin: 0;
  font-size: calc(3 * var(--u));
  white-space: nowrap;
}

.summary-count {
  width: fit-content;
  margin: calc(0.6 * var(--u)) auto 0;
  padding: calc(0.2 * var(--u)) calc(1.2 * var(--u));
  border: 2px solid var(--outline);
  border-radius: var(--radius-pill);
  background: var(--surface);
  font-size: calc(1.3 * var(--u));
  font-weight: 700;
}

.podium {
  width: calc(50 * var(--u));
  height: calc(25 * var(--u));
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: calc(0.8 * var(--u));
  margin: 0;
  padding: 0;
  list-style: none;
}

.step {
  --step-color: var(--accent);
  --medal: var(--medal-bronze);
  --step-height: calc(8 * var(--u));
  flex: 0 1 calc(16 * var(--u));
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: calc(0.4 * var(--u));
  animation: step-rise 600ms ease-out backwards;
}

/* The winner stands in the middle, and arrives last. */
.place-1 {
  order: 2;
  animation-delay: 700ms;
}

.place-2 {
  order: 1;
  animation-delay: 350ms;
}

.place-3 {
  order: 3;
}

.rank-1 {
  --step-color: var(--star);
  --medal: var(--medal-gold);
  --step-height: calc(15 * var(--u));
}

.rank-2 {
  --step-color: var(--accent-secondary);
  --medal: var(--medal-silver);
  --step-height: calc(11 * var(--u));
}

.step-medal {
  padding: calc(0.4 * var(--u));
  border-radius: 50%;
  background: var(--mark-ground);
  color: var(--medal);
  font-size: calc(2.1 * var(--u));
}

.step-name {
  max-width: 100%;
  padding: calc(0.3 * var(--u)) calc(1 * var(--u));
  border: 2px solid var(--outline);
  border-radius: var(--radius);
  background: var(--surface);
  font-size: calc(1.6 * var(--u));
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  overflow-wrap: anywhere;
}

.step-block {
  box-sizing: border-box;
  width: 100%;
  height: var(--step-height);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: calc(0.3 * var(--u));
  border: 3px solid var(--outline);
  border-radius: var(--radius) var(--radius) 0 0;
  background: color-mix(in srgb, var(--step-color) 45%, var(--surface));
}

.step-rank {
  font-family: var(--font-display);
  font-size: calc(3.4 * var(--u));
  line-height: 1;
}

.step-score {
  font-size: calc(1.4 * var(--u));
  font-weight: 700;
}

.rest {
  box-sizing: border-box;
  width: calc(50 * var(--u));
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: calc(0.3 * var(--u)) calc(2 * var(--u));
  margin: 0;
  padding: calc(1 * var(--u)) calc(1.4 * var(--u));
  border: 3px solid var(--outline);
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface) 82%, transparent);
  list-style: none;
  font-size: calc(1.4 * var(--u));
}

.rest.many {
  grid-template-columns: 1fr 1fr 1fr;
  font-size: calc(1.15 * var(--u));
}

.rest li {
  min-width: 0;
  display: flex;
  gap: 0.6em;
}

.rest-rank {
  min-width: 1.4em;
  color: var(--muted);
  font-family: var(--font-display);
}

.rest-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rest strong {
  color: var(--accent);
}

.stats {
  width: calc(41 * var(--u));
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: calc(0.9 * var(--u));
  margin: 0;
  padding: 0;
  list-style: none;
}

.stat {
  box-sizing: border-box;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: calc(0.9 * var(--u));
  padding: calc(0.8 * var(--u)) calc(1 * var(--u));
  border: 3px solid var(--outline);
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface) 82%, transparent);
}

.stat:last-child:nth-child(odd) {
  grid-column: 1 / -1;
}

.stat-icon {
  padding: calc(0.4 * var(--u));
  border-radius: var(--radius-sm);
  background: var(--mark-ground);
  font-size: calc(2 * var(--u));
}

.tone-anime {
  color: var(--mark-anime);
}

.tone-slot {
  color: var(--mark-slot);
}

.tone-song {
  color: var(--mark-song);
}

.tone-artist {
  color: var(--mark-artist);
}

.tone-choice {
  color: var(--mark-choice);
}

.stat-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.stat-title {
  color: var(--accent);
  font-size: calc(1.05 * var(--u));
  font-weight: 700;
}

.stat-winner {
  font-size: calc(1.5 * var(--u));
  line-height: 1.25;
}

.stat-winner,
.stat-detail {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.stat-detail {
  color: var(--muted);
  font-size: calc(1.05 * var(--u));
}

@keyframes summary-in {
  from {
    opacity: 0;
  }
}

@keyframes step-rise {
  from {
    opacity: 0;
    transform: translateY(40%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .summary,
  .step {
    animation: none;
  }
}
</style>
