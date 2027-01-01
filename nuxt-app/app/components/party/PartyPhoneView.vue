<script setup lang="ts">
import type { PartyHostState } from "~/composables/usePartyHost";

const props = defineProps<{ state: PartyHostState; seats: number[]; hideOn: boolean; addSeat: ReturnType<typeof usePartySeats>["addSeat"]; large: boolean }>();
const emit = defineEmits<{ close: []; large: []; hide: [on: boolean] }>();

const isSeat = (id: number) => props.seats.includes(id);
// The host's own players first, then people on phones: a typed-in player has no screen of their own.
const rank = (player: { id: number; phone: boolean }) => (isSeat(player.id) ? 2 : Number(player.phone));
const players = computed(() => [...props.state.scoreboard.players].sort((a, b) => rank(b) - rank(a)));
const chosen = ref<number | null>(null);
const current = computed(() => players.value.find((p) => p.id === chosen.value) ?? players.value[0] ?? null);

// Left-out players are kept by name, since ids start over with every party.
const VIEW_KEY = "gaqSrs:partyPhoneGrid";
const grid = ref(false);
const leftOut = ref<string[]>([]);
onMounted(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "{}") as { grid?: unknown; leftOut?: unknown };
    grid.value = saved.grid === true;
    if (Array.isArray(saved.leftOut)) leftOut.value = saved.leftOut.filter((name) => typeof name === "string");
  } catch {
    // It starts on one phone.
  }
});
watch([grid, leftOut], () => {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify({ grid: grid.value, leftOut: leftOut.value }));
  } catch {
    // The choice still holds until the page reloads.
  }
});
const inGrid = (name: string) => !leftOut.value.includes(name);
const gridPlayers = computed(() => players.value.filter((player) => inGrid(player.name)));
function toggleInGrid(name: string) {
  leftOut.value = inGrid(name) ? [...leftOut.value, name] : leftOut.value.filter((other) => other !== name);
}

const newName = ref("");
const adding = ref(false);
const addError = ref<string | null>(null);
async function add() {
  const name = newName.value.trim();
  if (!name || adding.value) return;
  adding.value = true;
  addError.value = null;
  const result = await props.addSeat(name);
  adding.value = false;
  if ("error" in result) {
    addError.value = result.error;
    return;
  }
  newName.value = "";
  chosen.value = result.id;
  leftOut.value = leftOut.value.filter((other) => other !== name);
}
</script>

<template>
  <div class="phone-view">
    <div class="phone-head">
      <h2 v-if="!large" class="phone-title">Phone view</h2>
      <div class="phone-seg" role="group" aria-label="How many phones to show">
        <button type="button" :aria-pressed="!grid" @click="grid = false">One</button>
        <button type="button" :aria-pressed="grid" @click="grid = true">Grid</button>
      </div>
      <select v-if="!grid && current" class="phone-field phone-pick" aria-label="Whose phone to show" :value="current.id" @change="chosen = Number(($event.target as HTMLSelectElement).value)">
        <option v-for="player in players" :key="player.id" :value="player.id">{{ player.name }}{{ isSeat(player.id) ? " (you)" : player.phone ? "" : " (no phone)" }}</option>
      </select>
      <template v-if="!large">
        <button type="button" class="phone-chip" title="Use the whole window (Shift+F)" @click="emit('large')">Open large</button>
        <button type="button" class="phone-close" aria-label="Close the phone view" title="Close" @click="emit('close')">✕</button>
      </template>
    </div>

    <form class="phone-add" @submit.prevent="add">
      <input v-model="newName" class="phone-field" maxlength="24" autocomplete="off" placeholder="Play from here: name" aria-label="Name of a player to play from here">
      <button type="submit" class="phone-chip" :disabled="adding || !newName.trim()">{{ adding ? "Adding..." : "Add a player" }}</button>
    </form>
    <p v-if="addError" class="phone-error" role="alert">{{ addError }}</p>
    <label v-if="seats.length" class="phone-hide">
      <input type="checkbox" :checked="hideOn" @change="emit('hide', ($event.target as HTMLInputElement).checked)">
      Hide answers on this panel while I play
    </label>

    <template v-if="grid && players.length">
      <div class="phone-who" role="group" aria-label="Whose phones to show">
        <button v-for="player in players" :key="player.id" type="button" class="phone-chip" :aria-pressed="inGrid(player.name)" @click="toggleInGrid(player.name)">{{ player.name }}</button>
        <button v-if="gridPlayers.length < players.length" type="button" class="phone-text-btn" @click="leftOut = []">Show all</button>
        <button v-else type="button" class="phone-text-btn" @click="leftOut = players.map((player) => player.name)">Clear</button>
      </div>
      <p v-if="!gridPlayers.length" class="phone-note">Pick whose phones to show.</p>
      <ul v-else class="phone-grid">
        <li v-for="player in gridPlayers" :key="player.id">
          <p class="phone-name">{{ player.name }}<small>{{ isSeat(player.id) ? "You" : player.phone ? (player.connected ? "" : "Disconnected") : "No phone" }}</small></p>
          <PartyPhoneFrame :player-id="player.id" :name="player.name" :play="isSeat(player.id)" ask :hide="hideOn && seats.length > 0" />
        </li>
      </ul>
    </template>
    <template v-else>
      <p class="phone-note">
        {{ !current ? "Nobody has joined yet, so this is a sample player." : isSeat(current.id) ? "You are playing this one. Click the phone, then Space buzzes too." : "What this player sees right now. Look only: taps here do nothing." }}
      </p>
      <PartyPhoneFrame class="phone-one" :player-id="current?.id ?? 0" :name="current?.name ?? 'a player'" :play="current !== null && isSeat(current.id)" :ask="false" :hide="hideOn && seats.length > 0" />
    </template>
  </div>
</template>

<style scoped>
.phone-view {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.phone-head,
.phone-who {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.phone-title {
  flex: 1;
  margin: 0;
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 400;
}

.phone-seg {
  display: flex;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.phone-seg button {
  padding: 6px 12px;
  border: none;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}

.phone-seg button[aria-pressed="true"],
.phone-chip[aria-pressed="true"] {
  background: var(--surface-raised);
  color: var(--text);
  box-shadow: inset 0 0 0 1px var(--accent);
}

.phone-field {
  min-width: 0;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font: inherit;
  font-size: 14px;
}

.phone-pick {
  max-width: 55%;
}

.phone-add {
  display: flex;
  gap: 8px;
}

.phone-add .phone-field {
  flex: 1;
  max-width: 320px;
}

.phone-chip {
  padding: 6px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 14px;
  white-space: nowrap;
  cursor: pointer;
}

.phone-chip:hover:not(:disabled) {
  color: var(--text);
}

.phone-chip:disabled {
  opacity: 0.5;
  cursor: default;
}

.phone-text-btn,
.phone-close {
  padding: 4px 8px;
  border: none;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}

.phone-hide {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}

.phone-note,
.phone-error {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.phone-error {
  color: var(--fail);
}

.phone-one {
  align-self: center;
  max-width: 400px;
}

.phone-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(190px, 100%), 1fr));
  gap: 14px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.phone-grid li {
  min-width: 0;
  max-width: 400px;
}

.phone-name {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin: 0 0 4px;
  overflow-wrap: anywhere;
  font-size: 14px;
}

.phone-name small {
  flex: none;
  color: var(--muted);
}
</style>
