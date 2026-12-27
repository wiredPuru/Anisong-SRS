<script setup lang="ts">
import type { PartyHostState } from "~/composables/usePartyHost";

const props = defineProps<{ state: PartyHostState }>();
defineEmits<{ close: [] }>();

// People on phones first: a typed-in player has no screen of their own.
const players = computed(() => [...props.state.scoreboard.players].sort((a, b) => Number(b.phone) - Number(a.phone)));
const chosen = ref<number | null>(null);
const playerId = computed(() => (players.value.some((p) => p.id === chosen.value) ? chosen.value! : (players.value[0]?.id ?? 0)));
</script>

<template>
  <div class="phone-view">
    <div class="phone-head">
      <h2 class="phone-title">Phone view</h2>
      <select v-if="players.length" class="phone-pick" aria-label="Whose phone to show" :value="playerId" @change="chosen = Number(($event.target as HTMLSelectElement).value)">
        <option v-for="player in players" :key="player.id" :value="player.id">{{ player.name }}{{ player.phone ? "" : " (no phone)" }}</option>
      </select>
      <button type="button" class="phone-close" aria-label="Close the phone view" title="Close" @click="$emit('close')">✕</button>
    </div>
    <p class="phone-note">{{ players.length ? "What this player sees right now. Look only: taps here do nothing." : "Nobody has joined yet, so this is a sample player." }}</p>
    <iframe :key="playerId" class="phone-frame" title="What the player sees" :src="`/party/phone?player=${playerId}`" />
  </div>
</template>

<style scoped>
.phone-view {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.phone-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.phone-title {
  flex: 1;
  margin: 0;
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 400;
}

.phone-pick {
  min-width: 0;
  max-width: 55%;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font: inherit;
  font-size: 14px;
}

.phone-close {
  padding: 4px 8px;
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 16px;
  cursor: pointer;
}

.phone-note {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.phone-frame {
  align-self: center;
  width: min(100%, 400px);
  height: 700px;
  border: 6px solid var(--outline);
  border-radius: 28px;
  background: #191c25;
}
</style>
