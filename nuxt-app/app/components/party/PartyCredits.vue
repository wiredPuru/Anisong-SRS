<script setup lang="ts">
import type { PartySummary } from "~/composables/usePartyDisplay";

/** The fun stats, rolling by like a film's credits. `after` holds them back until the scores have landed. */
const props = defineProps<{ stats: PartySummary["stats"]; after: number }>();

const WINDOW = 50;
const ENTRY = 6.4;
const UNITS_PER_SECOND = 2.8;

// A new order every time the screen opens, kept while the stats are sent again.
const places = new Map<string, number>();
function placeOf(id: string): number {
  if (!places.has(id)) places.set(id, Math.random());
  return places.get(id)!;
}
const shuffled = computed(() => [...props.stats].sort((a, b) => placeOf(a.id) - placeOf(b.id)));
const roll = computed(() => ({
  "--window": WINDOW,
  "--entry": ENTRY,
  "--after": `${props.after}ms`,
  "--enter": `${WINDOW / UNITS_PER_SECOND}s`,
  "--lap": `${Math.max(WINDOW, shuffled.value.length * ENTRY) / UNITS_PER_SECOND}s`,
  "--half": Math.ceil(shuffled.value.length / 2),
}));
</script>

<template>
  <section class="credits" aria-label="Fun stats" :style="roll">
    <div class="enter">
      <div class="reel">
        <!-- The second copy follows the first, so the roll has no end. -->
        <ul v-for="copy in 2" :key="copy" class="copy" :aria-hidden="copy === 2 || undefined">
          <li v-for="stat in shuffled" :key="stat.id" class="stat">
            <span class="title">{{ stat.title }}</span>
            <strong class="who">{{ stat.winner }}</strong>
            <span class="detail">{{ stat.detail }}</span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
.credits {
  width: calc(33 * var(--u));
  height: calc(var(--window) * var(--u));
  overflow: hidden;
  color: var(--finale-text);
  text-align: right;
  text-shadow: var(--finale-shadow);
  mask-image: linear-gradient(transparent, #000 14%, #000 86%, transparent);
}

.enter {
  animation: enter var(--enter) linear var(--after) backwards;
}

.reel {
  animation: roll var(--lap) linear calc(var(--after) + var(--enter)) infinite;
}

.copy {
  box-sizing: border-box;
  min-height: calc(var(--window) * var(--u));
  margin: 0;
  /* Room for the shadow, which the window would cut off. */
  padding: 0 calc(0.8 * var(--u));
  list-style: none;
}

.stat {
  height: calc(var(--entry) * var(--u));
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}

.stat > * {
  flex: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.title {
  color: var(--finale-gold);
  font-size: calc(1.2 * var(--u));
  font-weight: 700;
}

.who {
  font-size: calc(1.8 * var(--u));
}

.detail {
  font-size: calc(1.25 * var(--u));
  font-weight: 700;
}

/* A picture cannot roll, so it shows them all. */
[data-shot] .credits {
  width: auto;
  height: auto;
  mask-image: none;
}

[data-shot] .copy {
  --entry: calc(min(4.9, 50 / var(--half)));
  display: grid;
  grid-auto-flow: column;
  grid-template-rows: repeat(var(--half), auto);
  grid-template-columns: repeat(2, calc(18 * var(--u)));
  min-height: 0;
}

[data-shot] .copy[aria-hidden] {
  display: none;
}

[data-shot] .title,
[data-shot] .detail {
  font-size: calc(0.95 * var(--u));
}

[data-shot] .who {
  font-size: calc(1.25 * var(--u));
}

@keyframes enter {
  from {
    transform: translateY(calc(var(--window) * var(--u)));
  }
}

@keyframes roll {
  to {
    transform: translateY(-50%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .credits {
    width: auto;
    height: auto;
    mask-image: none;
  }

  .enter,
  .reel {
    animation: none;
  }

  .copy {
    --entry: calc(min(4.9, 50 / var(--half)));
    display: grid;
    grid-auto-flow: column;
    grid-template-rows: repeat(var(--half), auto);
    grid-template-columns: repeat(2, calc(18 * var(--u)));
    min-height: 0;
  }

  .copy[aria-hidden] {
    display: none;
  }

  .title,
  .detail {
    font-size: calc(0.95 * var(--u));
  }

  .who {
    font-size: calc(1.25 * var(--u));
  }
}
</style>
