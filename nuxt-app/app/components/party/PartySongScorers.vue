<script setup lang="ts">
import type { PartySongScorer } from "~/composables/usePartyPlayer";
import { MARK_ICONS } from "~/utils/partyMarks";
import { signedPoints } from "~/utils/partyRoundPoints";

/** Who got what on a song, best first. */
defineProps<{ scorers: PartySongScorer[]; myId?: number | null }>();

const PART_LABELS = { wrongBuzz: "Wrong buzz", other: "Points" };
type Part = PartySongScorer["parts"][number];
const partIcon = ({ mark }: Part) => (mark === "wrongBuzz" || mark === "other" ? null : MARK_ICONS[mark].icon);
const partLabel = ({ mark }: Part) => (mark === "wrongBuzz" || mark === "other" ? PART_LABELS[mark] : MARK_ICONS[mark].label);
</script>

<template>
  <ul v-if="scorers.length" class="scorers" aria-label="Points on this song">
    <li v-for="scorer in scorers" :key="scorer.id" :class="{ me: scorer.id === myId }">
      <span v-for="part in scorer.parts" :key="part.mark" class="part" :class="{ minus: part.points < 0 }">
        <PartyIcon v-if="partIcon(part)" :name="partIcon(part)!" />
        {{ signedPoints(part.points) }} {{ partLabel(part) }}
      </span>
      <span class="who">{{ scorer.name }}{{ scorer.id === myId ? " (you)" : "" }}</span>
    </li>
  </ul>
  <p v-else class="nobody">Nobody got points</p>
</template>

<style scoped>
.scorers,
.nobody {
  margin: 0;
  padding: 0;
  font-size: 14px;
}

.nobody {
  color: var(--muted);
}

.scorers {
  display: flex;
  flex-direction: column;
  gap: 6px;
  list-style: none;
}

.scorers li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
}

.part {
  display: inline-flex;
  align-items: center;
  gap: 0.3em;
  padding: 0.1em 0.5em;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--pass) 22%, var(--surface));
  font-weight: 700;
  white-space: nowrap;
}

.part.minus {
  background: color-mix(in srgb, var(--fail) 26%, var(--surface));
}

.who {
  min-width: 0;
  overflow-wrap: anywhere;
}

.me .who {
  color: var(--accent);
  font-weight: 700;
}
</style>
