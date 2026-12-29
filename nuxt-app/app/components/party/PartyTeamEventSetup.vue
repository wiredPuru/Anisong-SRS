<script setup lang="ts">
import type { PartyHostState } from "~/composables/usePartyHost";
import { CATEGORY_PICKS, categoryFromKey, categoryKey, categoryLabel, clampSetupNumber, parseStoredSetup, serializeSetup, SETUP_STORAGE_KEY, TEAM_EVENT_LIMITS, type TeamCategory, type TeamEventSetup } from "~/utils/partyTeamEvent";

const props = defineProps<{ open: boolean; state: PartyHostState }>();
const emit = defineEmits<{ close: []; opened: [] }>();

const PICKS: readonly (TeamCategory | null)[] = [null, ...CATEGORY_PICKS];
const OLDER_DECADES: readonly TeamCategory[] = [1960, 1970, 1980].map((from) => ({ kind: "decade", from }));

const setup = ref<TeamEventSetup>(parseStoredSetup(null));
const options = ref<{ genres: string[]; tags: { name: string }[] } | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);

onMounted(() => {
  try {
    setup.value = parseStoredSetup(localStorage.getItem(SETUP_STORAGE_KEY));
  } catch {
    // It starts from the usual setup.
  }
});
watch(() => props.open, async (open) => {
  error.value = null;
  if (!open || options.value) return;
  // Without the list, the usual categories still work.
  options.value = await $fetch<{ genres: string[]; tags: { name: string }[] }>("/api/party/host/filter-options").catch(() => null);
});

const chosen = computed(() => categoryKey(setup.value.category));
const isPick = computed(() => PICKS.some((pick) => categoryKey(pick) === chosen.value));
const byName = (a: string, b: string) => a.localeCompare(b);
const genres = computed(() => [...(options.value?.genres ?? [])].sort(byName));
const tags = computed(() => (options.value?.tags ?? []).map(({ name }) => name).sort(byName));
const known = computed(() => isPick.value || [...genres.value.map((name) => `genre:${name}`), ...tags.value.map((name) => `tag:${name}`), ...OLDER_DECADES.map(categoryKey)].includes(chosen.value));

function setNumber(key: "songs" | "perTeam", input: HTMLInputElement) {
  const value = Number(input.value);
  if (input.value.trim() && Number.isFinite(value)) setup.value = { ...setup.value, [key]: clampSetupNumber(key, value) };
  input.value = String(setup.value[key]);
}
function choose(category: TeamCategory | null) {
  setup.value = { ...setup.value, category };
}

const players = computed(() => props.state.scoreboard.players.filter((p) => !p.phone || p.connected).length);
const source = computed(() => (props.state.endless ? "Songs come from the same place as Endless." : "Songs come from your whole library."));

async function openEvent() {
  busy.value = true;
  error.value = null;
  try {
    await $fetch("/api/party/host/team-event", { method: "POST", body: { op: "open", setup: setup.value } });
    try {
      localStorage.setItem(SETUP_STORAGE_KEY, serializeSetup(setup.value));
    } catch {
      // Only next time's starting point is lost.
    }
    emit("opened");
  } catch (err) {
    error.value = extractErrorMessage(err, "That did not work. Try again.");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <PartyHostDialog :open="open" title="Team event" @close="emit('close')">
    <fieldset class="field">
      <legend>Category</legend>
      <div class="picks">
        <button v-for="pick in PICKS" :key="categoryKey(pick)" type="button" class="pick" :aria-pressed="chosen === categoryKey(pick)" @click="choose(pick)">{{ categoryLabel(pick) }}</button>
      </div>
      <select class="other" aria-label="Another genre or tag" :value="isPick ? '' : chosen" @change="choose(categoryFromKey(($event.target as HTMLSelectElement).value))">
        <option value="" disabled>Another genre or tag</option>
        <option v-if="!known" :value="chosen">{{ categoryLabel(setup.category) }}</option>
        <optgroup label="Decades"><option v-for="decade in OLDER_DECADES" :key="categoryKey(decade)" :value="categoryKey(decade)">{{ categoryLabel(decade) }}</option></optgroup>
        <optgroup label="Genres"><option v-for="name in genres" :key="name" :value="`genre:${name}`">{{ name }}</option></optgroup>
        <optgroup label="Tags"><option v-for="name in tags" :key="name" :value="`tag:${name}`">{{ name }}</option></optgroup>
      </select>
    </fieldset>

    <div class="numbers">
      <label>Songs <PartyNumberInput :min="TEAM_EVENT_LIMITS.songs[0]" :max="TEAM_EVENT_LIMITS.songs[1]" :value="setup.songs" @change="setNumber('songs', $event.target as HTMLInputElement)" /></label>
      <label>People per team <PartyNumberInput :min="TEAM_EVENT_LIMITS.perTeam[0]" :max="TEAM_EVENT_LIMITS.perTeam[1]" :value="setup.perTeam" @change="setNumber('perTeam', $event.target as HTMLInputElement)" /></label>
    </div>
    <p class="note">{{ source }}</p>

    <div class="foot">
      <button type="button" class="go" :disabled="busy || players < 2" @click="openEvent">Draw the teams</button>
      <span v-if="players < 2" class="note">Needs at least 2 players.</span>
      <span v-if="error" class="problem" role="alert">{{ error }}</span>
    </div>
  </PartyHostDialog>
</template>

<style scoped>
.field {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  border: none;
}

.field legend {
  margin-bottom: 8px;
  padding: 0;
  color: var(--muted);
  font-size: 14px;
}

.picks {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 20px;
}

.pick {
  padding: 6px 0;
  border: none;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--text);
  font: inherit;
  font-size: 16px;
  cursor: pointer;
}

.pick:hover {
  border-color: var(--border);
}

.pick[aria-pressed="true"] {
  border-color: var(--accent);
  font-weight: 700;
}

.other,
.numbers input {
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface-sunken);
  color: var(--text);
  font: inherit;
}

.numbers {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 28px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}

.numbers label {
  display: flex;
  align-items: center;
  gap: 10px;
}

.numbers input {
  width: 72px;
}

.note,
.problem {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
}

.problem {
  color: var(--fail);
}

.foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}

.go {
  padding: 10px 20px;
  border: none;
  border-radius: 6px;
  background: var(--accent);
  color: var(--accent-ink);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.go:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
