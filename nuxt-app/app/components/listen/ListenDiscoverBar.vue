<script setup lang="ts">
import type { useDiscoverKeep } from "~/composables/useDiscoverKeep";
import type { DiscoverSong } from "~/utils/discover";

/** What to do with the song Discover is playing. It never names the song, which may be hidden. */
const props = defineProps<{ keep: ReturnType<typeof useDiscoverKeep>; song: DiscoverSong; offline: boolean }>();

const target = props.keep.target;
const state = computed(() => props.keep.states[props.song.annSongId]);
const addLabel = computed(() => props.keep.addLabel(props.song));
const undoable = computed(() => props.keep.undoable.value);
</script>

<template>
  <div class="discover-bar" role="group" aria-label="This song">
    <button type="button" class="bar-btn add" :disabled="!addLabel || state?.busy || offline" @click="keep.add(song)">
      {{ state?.busy ? "Saving..." : (addLabel ?? "In library") }}
    </button>
    <DeckTargetPicker v-model="target" label="Deck" :disabled="state?.busy" class="bar-deck" />
    <button type="button" class="bar-btn" :disabled="state?.busy" :aria-pressed="state?.dismissed ?? false" @click="keep.setDismissed(song, !state?.dismissed)">
      {{ state?.dismissed ? "Take back Not interested" : "Not interested" }}
    </button>
    <p class="bar-note" role="status" aria-live="polite">
      <span v-if="state?.message" :class="{ failed: state.message.failed }">{{ state.message.text }}</span>
      <template v-else-if="undoable">
        That song won't play again. <button type="button" class="undo" @click="keep.setDismissed(undoable, false)">Undo</button>
      </template>
    </p>
  </div>
</template>

<style scoped>
.discover-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-top: 10px;
  padding: 0 12px;
}

.bar-btn {
  padding: 8px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-raised);
  color: var(--text);
  font: 700 14px var(--font-sans);
  cursor: pointer;
}

.bar-btn.add {
  border-color: var(--accent);
}

.bar-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.bar-deck :deep(select) {
  max-width: 200px;
}

.bar-note {
  flex: 1 1 200px;
  min-width: 0;
  min-height: 1.4em;
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.bar-note .failed {
  color: var(--fail);
}

.undo {
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}

@media (max-width: 820px) {
  .discover-bar {
    padding: 0 4px;
  }

  .bar-deck,
  .bar-note {
    order: 1;
    flex-basis: 100%;
  }
}
</style>
