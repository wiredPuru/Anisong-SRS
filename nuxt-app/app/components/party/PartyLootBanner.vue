<script setup lang="ts">
import type { PartyLootStatus } from "~/composables/usePartyHost";
import type { LootBags } from "~/composables/usePartyLootRound";
import { lootHeadline } from "~/utils/partyLootHeadline";

defineProps<{ status: PartyLootStatus; round: LootBags | null }>();
const emit = defineEmits<{ open: [] }>();
</script>

<template>
  <button type="button" class="banner" aria-haspopup="dialog" @click="emit('open')">
    <strong>Looting mode is on</strong>
    <span class="now">{{ status.error ?? lootHeadline(status, round) }}</span>
    <span class="go">Open looting</span>
  </button>
</template>

<style scoped>
.banner {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
  padding: 8px 14px;
  border: 2px solid var(--star);
  border-radius: var(--radius-sm);
  /* Opaque, since the page scrolls under it on a phone. */
  background: color-mix(in srgb, var(--star) 16%, var(--surface));
  color: var(--text);
  font: inherit;
  font-size: 15px;
  text-align: left;
  cursor: pointer;
}

.banner:hover {
  background: color-mix(in srgb, var(--star) 26%, var(--surface));
}

.banner strong {
  color: var(--star);
}

.now {
  flex: 1;
  font-variant-numeric: tabular-nums;
}

.go {
  padding: 3px 12px;
  border-radius: var(--radius-pill);
  background: var(--star);
  color: #1d2029;
  font-size: 14px;
  font-weight: 700;
}

@media (max-width: 1100px) {
  .banner {
    position: sticky;
    top: 0;
    z-index: var(--z-chrome);
  }
}
</style>
