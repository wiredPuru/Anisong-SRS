<script setup lang="ts">
import { ENDLESS_TIERS, parseAmount, tickedTiers, TIER_LABELS, tierShare, toggleTier, type PartyDifficulties, type PartyEndlessTier } from "~/utils/endlessDifficulties";
import { SONG_POPULARITIES, type SongPopularity } from "~/utils/endlessPresets";

/** How hard and how well liked the songs are, for an endless playlist or a looting box. */
const props = defineProps<{ outsideLibrary: boolean }>();
const difficulties = defineModel<PartyDifficulties>("difficulties", { required: true });
const popularity = defineModel<SongPopularity>("popularity", { required: true });

// Catalog hints name each tier's cells in the popularity x guess-rate grid
// (feature 128b); a song with no guess rate counts as 30-50%.
const HINTS: Record<PartyEndlessTier, { library: string; catalog: string }> = {
  veryEasy: { library: "", catalog: "Top 500 anime, songs at least half of AMQ players get right." },
  easy: {
    library: "Mostly the top 500 most popular anime, with a 10% sprinkle of anything.",
    catalog: "Top 500 anime with songs 30-50% of players get right, or anime ranked 500-1000 with songs half get right.",
  },
  medium: {
    library: "Mostly the top 1000 most popular anime, with a 10% sprinkle of anything.",
    catalog: "Top 500 anime with songs under 30% get right, anime ranked 500-1000 with songs 30-50% get right, or less popular anime with songs half get right.",
  },
  hard: {
    library: "Every anime in the pool, leaning on ones outside the top 500.",
    catalog: "Anime ranked 500-1000 with songs under 30% get right, or less popular anime with songs under half get right.",
  },
};

const tiers = computed(() => ENDLESS_TIERS.filter((tier) => props.outsideLibrary || tier !== "veryEasy"));
const ticked = computed(() => tickedTiers(difficulties.value));
const mixed = computed(() => ticked.value.length > 1);
const hint = computed(() => {
  const [only] = ticked.value;
  if (!only) return props.outsideLibrary ? "Any song, including ones with no difficulty rating." : "Any anime in the pool, no weighting.";
  if (!mixed.value) return props.outsideLibrary ? HINTS[only].catalog : HINTS[only].library;
  const chance = "Each song rolls its difficulty by these shares.";
  return props.outsideLibrary ? chance : `${chance} By popularity: Easy is the top 500 anime, Medium is 500-1000, Hard is the rest.`;
});
const popularityHint = computed(() => SONG_POPULARITIES.find(({ id }) => id === popularity.value)!.hint);

function setAmount(tier: PartyEndlessTier, input: HTMLInputElement) {
  const amount = parseAmount(input.value);
  if (amount === null) input.value = String(difficulties.value![tier]);
  else difficulties.value = { ...difficulties.value, [tier]: amount };
}
</script>

<template>
  <div class="picks">
    <div class="levels" role="group" aria-label="Difficulty">
      <button
        v-for="tier in tiers"
        :key="tier"
        type="button"
        class="level-pill"
        :class="{ active: ticked.includes(tier) }"
        :aria-pressed="ticked.includes(tier)"
        @click="difficulties = toggleTier(difficulties, tier)"
      >
        {{ TIER_LABELS[tier] }}
      </button>
      <button type="button" class="level-pill" :class="{ active: difficulties === null }" :aria-pressed="difficulties === null" @click="difficulties = null">Random</button>
    </div>
    <p v-if="difficulties && !mixed" class="hint">Pick more than one to mix them.</p>
    <div v-if="mixed" class="amounts">
      <label v-for="tier in ticked" :key="tier" class="amount-field">
        <span>{{ TIER_LABELS[tier] }}</span>
        <input type="number" min="1" max="100" step="1" :value="difficulties![tier]" @change="setAmount(tier, $event.target as HTMLInputElement)" />
        <span class="amount-share">{{ tierShare(difficulties, tier) }}%</span>
      </label>
    </div>
    <p class="hint">{{ hint }}</p>
    <!-- What the difficulty choice led to. -->
    <slot />

    <div class="levels" role="group" aria-label="Song popularity">
      <span class="levels-label">Song popularity</span>
      <button
        v-for="level in SONG_POPULARITIES"
        :key="level.id"
        type="button"
        class="level-pill"
        :class="{ active: popularity === level.id }"
        :aria-pressed="popularity === level.id"
        @click="popularity = level.id"
      >
        {{ level.label }}
      </button>
    </div>
    <p class="hint">{{ popularityHint }}{{ popularity === "any" ? "" : " Insert songs rarely have a count, so few come up." }}</p>
  </div>
</template>

<style scoped>
.picks {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.levels {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.levels-label {
  font-size: 14px;
  font-weight: 700;
}

.level-pill {
  padding: 6px 14px;
  border: 2px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.level-pill.active {
  border-color: var(--accent);
  color: var(--accent);
}

.amounts {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.amount-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  color: var(--muted);
}

.amount-field input {
  width: 84px;
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface-sunken);
  color: var(--text);
}

.amount-share {
  color: var(--text);
  font-weight: 700;
}

.hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}
</style>
