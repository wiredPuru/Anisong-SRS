<script setup lang="ts">
import type { PartySummary } from "~/composables/usePartyDisplay";
import type { PartyIconName } from "~/utils/partyIcons";

/** The fun stats, one at a time. `after` holds them back until the scores have landed. */
const props = defineProps<{ stats: PartySummary["stats"]; after: number }>();

const TURN_MS = 6000;
const ICONS: Record<string, { icon: PartyIconName; color: string }> = {
  streak: { icon: "fire", color: "anime" },
  voice: { icon: "headphonesRound", color: "artist" },
  artist: { icon: "microphone3", color: "song" },
  anime: { icon: "clapperboardPlay", color: "choice" },
  drought: { icon: "maskSad", color: "slot" },
  allLeader: { icon: "cupStar", color: "song" },
  allRegular: { icon: "medalRibbonStar", color: "anime" },
  allSong: { icon: "musicNotes", color: "artist" },
};
const iconOf = (id: string) => ICONS[id] ?? ICONS.allLeader!;

const turn = ref(0);
const current = computed(() => turn.value % Math.max(1, props.stats.length));
let timer: ReturnType<typeof setTimeout> | undefined;
function next() {
  turn.value += 1;
  timer = setTimeout(next, TURN_MS);
}
onMounted(() => (timer = setTimeout(next, props.after + TURN_MS)));
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <ul class="ticker" aria-label="Fun stats" :style="{ '--after': `${after}ms` }">
    <li v-for="(stat, i) in stats" :key="stat.id" class="stat" :class="{ current: i === current }">
      <span class="icon" :class="`tone-${iconOf(stat.id).color}`"><PartyIcon :name="iconOf(stat.id).icon" /></span>
      <span class="title">{{ stat.title }}</span>
      <strong class="winner">{{ stat.winner }}</strong>
      <span class="detail">{{ stat.detail }}</span>
    </li>
  </ul>
</template>

<style scoped>
/* All in one place, so the strip keeps its height as they take turns. */
.ticker {
  box-sizing: border-box;
  width: calc(78 * var(--u));
  display: grid;
  margin: 0;
  padding: calc(0.8 * var(--u)) calc(1.6 * var(--u));
  border: 3px solid var(--outline);
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface) 86%, transparent);
  list-style: none;
  animation: ticker-in 600ms ease-out var(--after) backwards;
}

.stat {
  grid-area: 1 / 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: calc(1.1 * var(--u));
  font-size: calc(1.6 * var(--u));
  opacity: 0;
  transform: translateY(40%);
  transition: opacity 500ms ease, transform 500ms ease;
}

.stat.current {
  opacity: 1;
  transform: none;
}

.icon {
  flex: none;
  padding: calc(0.3 * var(--u));
  border-radius: var(--radius-sm);
  background: var(--mark-ground);
  font-size: calc(1.9 * var(--u));
  line-height: 0;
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

.title {
  flex: none;
  color: var(--accent);
  font-weight: 700;
}

.winner {
  min-width: 0;
  overflow: hidden;
  font-size: calc(2 * var(--u));
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail {
  min-width: 0;
  overflow: hidden;
  color: var(--muted);
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* A picture has no turns to take, so it shows them all. */
[data-shot] .ticker {
  grid-template-columns: repeat(4, 1fr);
  gap: calc(0.6 * var(--u)) calc(1.4 * var(--u));
}

[data-shot] .stat {
  grid-area: auto;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0 calc(0.7 * var(--u));
  font-size: calc(0.95 * var(--u));
  opacity: 1;
  transform: none;
}

[data-shot] .icon {
  grid-row: 1 / 4;
}

[data-shot] .winner {
  font-size: calc(1.2 * var(--u));
}

@keyframes ticker-in {
  from {
    opacity: 0;
    transform: translateY(60%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ticker {
    animation: none;
  }

  .stat {
    transition: none;
  }
}
</style>
