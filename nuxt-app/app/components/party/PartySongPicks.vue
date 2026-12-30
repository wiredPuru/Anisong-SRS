<script setup lang="ts">
import type { PartyDifficulties } from "~/utils/endlessDifficulties";
import { SONG_POPULARITIES, type SongPopularity } from "~/utils/endlessPresets";

/** How hard and how well liked the songs are, for an endless playlist or a looting box. */
defineProps<{ outsideLibrary: boolean }>();
const difficulties = defineModel<PartyDifficulties>("difficulties", { required: true });
const popularity = defineModel<SongPopularity>("popularity", { required: true });

const popularityHint = computed(() => SONG_POPULARITIES.find(({ id }) => id === popularity.value)!.hint);
</script>

<template>
  <div class="picks">
    <DifficultyMixPicker v-model="difficulties" :outside-library="outsideLibrary" />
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

.hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}
</style>
