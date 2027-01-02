<script setup lang="ts">
import { forLibrary } from "~/utils/endlessDifficulties";
import { describePreset, toPresetSettings, type EndlessPreset, type EndlessPresetSettings } from "~/utils/endlessPresets";
import { lootCollected, lootHeadline, lootSettings, quizShareNote, quizShares } from "~/utils/partyLootHeadline";
import { clockLabel } from "~/utils/partyVideoCopy";
import { countActiveFilters, readStoredFilters, type StudyFilters } from "~/utils/studyFilters";
import type { PartyLootRound } from "~/composables/usePartyLootRound";
import type { PartyLootStatus } from "~/composables/usePartyHost";
import type { PartyNewGameDeck } from "~/composables/usePartyNewGame";

const props = defineProps<{ open: boolean; status: PartyLootStatus | null; loot: PartyLootRound; playerCount: number }>();
const emit = defineEmits<{ close: [] }>();

const { round, error, busy, send } = props.loot;
const { offlineMode } = useNetworkMode();

const SOURCES = [
  { id: "all", label: "All cards" },
  { id: "deck", label: "Manual deck" },
  { id: "online", label: "Online catalog" },
] as const;
type Source = (typeof SOURCES)[number]["id"];

const FIELDS = [
  { key: "titles", label: "Songs on the map", min: 5, max: 200 },
  { key: "towers", label: "Towers (5 songs each)", min: 0, max: 40 },
  { key: "carry", label: "Songs each player can loot", min: 1, max: 30 },
  { key: "seconds", label: "Seconds to loot", min: 15, max: 600 },
  { key: "bonus", label: "Bonus for your own card", min: 0, max: 100 },
] as const;

const numbers = reactive({ titles: 60, towers: 3, carry: 5, seconds: 90, bonus: 1, quiz: 0 });
const source = ref<Source>("all");
const deck = ref<PartyNewGameDeck | null>(null);
const difficulties = ref<EndlessPresetSettings["difficulties"]>(null);
const popularity = ref<EndlessPresetSettings["popularity"]>("any");
const downloadedOnly = ref(false);
const filters = ref<StudyFilters>(readStoredFilters(null));
const filtersOpen = ref(false);
const loaded = ref(false);
const loadError = ref(false);
const deckDeleted = ref(false);

const outsideLibrary = computed(() => source.value === "online");
const filterCount = computed(() => countActiveFilters(filters.value));
const songs = computed<EndlessPresetSettings | null>(() =>
  source.value === "deck" && !deck.value
    ? null
    : toPresetSettings({
        difficulties: difficulties.value,
        downloadedOnly: downloadedOnly.value,
        outsideLibrary: outsideLibrary.value,
        popularity: popularity.value,
        deckId: source.value === "deck" ? deck.value!.id : null,
        filters: filters.value,
      }),
);
const blocked = computed(() => (outsideLibrary.value && offlineMode.value === true ? "The online catalog needs online mode." : songs.value ? null : "Pick a manual deck."));

function showSongs(saved: EndlessPresetSettings, savedDeck: PartyNewGameDeck | null) {
  difficulties.value = saved.difficulties && { ...saved.difficulties };
  popularity.value = saved.popularity;
  downloadedOnly.value = saved.downloadedOnly;
  filters.value = readStoredFilters(JSON.stringify(saved.filters ?? {}));
  deck.value = savedDeck && { ...savedDeck };
  source.value = saved.outsideLibrary ? "online" : saved.deckId === null ? "all" : "deck";
  deckDeleted.value = saved.deckId !== null && !savedDeck;
}
const applyPreset = (preset: EndlessPreset) => showSongs(preset.settings, preset.deck);

function chooseSource(next: Source) {
  source.value = next;
  deckDeleted.value = false;
  if (next !== "online") difficulties.value = forLibrary(difficulties.value);
}

async function load() {
  loadError.value = false;
  try {
    const { setup, deck: savedDeck } = await props.loot.loadSetup();
    for (const key of Object.keys(numbers) as (keyof typeof numbers)[]) numbers[key] = setup[key];
    showSongs(setup.songs, savedDeck);
    loaded.value = true;
  } catch {
    loadError.value = true;
  }
}
watch(() => props.open, (open) => {
  if (open && !loaded.value) void load();
}, { immediate: true });

function setNumber(key: (typeof FIELDS)[number]["key"], input: HTMLInputElement) {
  const { min, max } = FIELDS.find((field) => field.key === key)!;
  const value = Math.round(Number(input.value));
  if (input.value.trim() && Number.isFinite(value)) numbers[key] = Math.min(max, Math.max(min, value));
  input.value = String(numbers[key]);
}

const towerNote = computed(() => {
  const towers = Math.min(numbers.towers, Math.floor(numbers.titles / 5));
  if (!towers) return "No towers: every song lies on its own.";
  const alone = numbers.titles - towers * 5;
  return `At a tower, players see five songs and choose. ${towers} tower${towers === 1 ? "" : "s"} hold ${towers * 5} of the ${numbers.titles} songs; ${alone} lie on their own.`;
});

const wantsChange = ref(false);
/** The settings are shown over an open box, which new ones replace. Not mid-round, when that would throw away what is being collected. */
const changing = computed(() => wantsChange.value && props.status !== null && props.status.phase !== "looting");

async function openBox() {
  if (songs.value && (await send({ op: "open", setup: { ...numbers, songs: songs.value } }))) wantsChange.value = false;
}

function keepSettings() {
  wantsChange.value = false;
  void load();
}

// The box may have been opened from another device, with settings of its own.
watch(() => props.status === null, (none) => {
  wantsChange.value = false;
  if (!none) void load();
});

async function startQuiz() {
  if (await send({ op: "quiz", size: numbers.quiz })) emit("close");
}

const players = computed(() => [...(round.value?.players ?? [])].sort((a, b) => b.bag.length - a.bag.length || a.name.localeCompare(b.name)));
const collected = computed(() => lootCollected(round.value));
/** Everyone's bag if they all fill up, as far as the songs on the map go. */
const fullBags = computed(() => quizShares(numbers.titles, Array.from({ length: props.playerCount }, () => numbers.carry)));
</script>

<template>
  <PartyHostDialog :open="open" title="Looting mode" wide @close="emit('close')">
    <template v-if="!status || changing">
      <p class="note">
        Players hover or tap to preview an anime, then walk close to collect it. The first player to grab a card owns its song.
        The collected songs become the quiz, using AMQ mode if enabled.
      </p>
      <p v-if="loadError" class="problem" role="alert">Couldn't load the setup. <button type="button" class="btn" @click="load">Try again</button></p>
      <template v-if="loaded">
        <div class="numbers">
          <label v-for="{ key, label, min, max } in FIELDS" :key="key" class="number">
            <span>{{ label }}</span>
            <PartyNumberInput step="1" :min="min" :max="max" :value="numbers[key]" @change="setNumber(key, $event.target as HTMLInputElement)" />
          </label>
        </div>
        <p class="note">Each card is a whole series, and its song can come from any season. More songs make a bigger map.</p>
        <p class="note">{{ towerNote }}</p>
        <PartyLootQuizSize v-model="numbers.quiz" />
        <p v-if="numbers.quiz && fullBags.length" class="note">If everyone fills their bag: {{ quizShareNote(numbers.quiz, fullBags) }}</p>
        <p v-if="playerCount > 0" class="note">
          {{ playerCount }} player{{ playerCount === 1 ? "" : "s" }} can collect up to {{ Math.min(numbers.titles, playerCount * numbers.carry) }} songs in all.
        </p>

        <h3 class="heading">Which songs</h3>
        <PartyEndlessPresets
          state-key="partyLootPreset"
          :current="songs"
          :current-deck="deck?.label ?? null"
          :running="false"
          :offline="offlineMode === true"
          @apply="applyPreset"
        />
        <div class="row" role="group" aria-label="Song source">
          <button
            v-for="{ id, label } in SOURCES"
            :key="id"
            type="button"
            class="pill"
            :class="{ active: source === id }"
            :aria-pressed="source === id"
            :disabled="id === 'online' && offlineMode === true"
            @click="chooseSource(id)"
          >
            {{ label }}
          </button>
          <button type="button" class="btn" @click="filtersOpen = true">Filters{{ filterCount ? ` (${filterCount})` : "" }}</button>
          <label v-if="!outsideLibrary" class="check"><input v-model="downloadedOnly" type="checkbox" /> Only songs I've downloaded</label>
        </div>
        <PartyDeckPicker v-if="source === 'deck'" v-model="deck" />
        <p v-if="deckDeleted && !deck" class="problem">The deck used last time was deleted. Pick another.</p>
        <PartySongPicks v-model:difficulties="difficulties" v-model:popularity="popularity" :outside-library="outsideLibrary" />

        <div class="row">
          <button type="button" class="btn main" :disabled="busy || blocked !== null" @click="openBox">{{ changing ? "Use these settings" : "Drop everyone in the box" }}</button>
          <button v-if="changing" type="button" class="btn" @click="keepSettings">Back</button>
          <span v-if="blocked" class="note">{{ blocked }}</span>
          <span v-else-if="changing" class="note">This makes a new box with new songs.{{ collected ? " What players collected is lost." : "" }}</span>
          <span v-else class="note">They can walk around while the songs load. Cards show when you press Start.</span>
        </div>
      </template>
    </template>

    <template v-else>
      <p class="headline" role="status">{{ lootHeadline(status, round) }}</p>
      <p v-if="status.error" class="problem" role="alert">{{ status.error }} Change the settings to try again.</p>
      <p v-else-if="status.phase !== 'preparing' && status.found < status.wanted" class="note">Only {{ status.found }} of the {{ status.wanted }} songs you asked for were found, so the box is smaller. Fewer filters or more difficulties give more.</p>

      <div class="row">
        <button v-if="status.phase === 'preparing' || status.phase === 'ready'" type="button" class="btn main" :disabled="busy || status.phase !== 'ready' || !status.found" @click="send({ op: 'start' })">
          Start ({{ clockLabel(status.seconds) }})
        </button>
        <button v-if="status.phase === 'looting'" type="button" class="btn main" :disabled="busy" @click="send({ op: 'finish' })">Stop now</button>
        <template v-if="status.phase === 'over'">
          <button type="button" class="btn main" :disabled="busy || !collected" @click="startQuiz">Start the quiz</button>
          <button type="button" class="btn" :disabled="busy" @click="send({ op: 'open' })">Loot again</button>
        </template>
        <button v-if="status.phase !== 'looting'" type="button" class="btn" @click="wantsChange = true">Change settings</button>
        <button type="button" class="btn" :disabled="busy" @click="send({ op: 'end' })">Close the box</button>
      </div>
      <p v-if="loaded" class="note">{{ lootSettings(numbers) }}</p>

      <template v-if="status.phase === 'over' && collected">
        <PartyLootQuizSize v-model="numbers.quiz" />
        <p class="note">{{ quizShareNote(numbers.quiz, players.map(({ bag }) => bag.length)) }}</p>
      </template>
      <p v-if="status.phase === 'over'" class="note">
        {{ collected ? "They play next, in random order. Any song still waiting in the queue is removed, and an endless playlist carries on afterwards." : "Nobody collected a song, so there is no quiz to play." }}
      </p>
      <p v-if="!players.length" class="note">Nobody is in the box yet. Phones drop in by themselves.</p>
      <ul v-else class="players">
        <li v-for="player in players" :key="player.id" :class="{ away: player.away }">
          <span class="who">{{ player.name }}<small v-if="player.away"> (away)</small></span>
          <span class="count">{{ player.bag.length }}/{{ status.carry }}</span>
          <span class="titles">{{ player.bag.join(", ") }}</span>
        </li>
      </ul>
      <p v-if="round && (status.phase === 'looting' || status.phase === 'over')" class="note">{{ round.left }} card{{ round.left === 1 ? "" : "s" }} still in the box. Only you see who holds what.</p>
      <p v-if="status.phase === 'preparing' && songs" class="note">{{ describePreset(songs, deck?.label ?? null) }}</p>
    </template>
    <p v-if="error" class="problem" role="alert">{{ error }}</p>
  </PartyHostDialog>

  <StudyFiltersModal
    :open="filtersOpen"
    :filters="filters"
    api-base="/api/party/host"
    title="Looting filters"
    hint="Only songs matching every filter are put in the box."
    @close="filtersOpen = false"
    @apply="filters = $event; filtersOpen = false"
  />
</template>

<style scoped>
.note,
.problem,
.headline,
.heading {
  margin: 0;
}

.note {
  color: var(--muted);
  font-size: 14px;
}

.problem {
  color: var(--fail);
  font-size: 14px;
  font-weight: 700;
}

.heading {
  font-size: 16px;
}

.headline {
  font-size: 22px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.numbers {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 12px;
}

.number {
  display: grid;
  gap: 4px;
  color: var(--muted);
  font-size: 14px;
}

.number input {
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font: inherit;
  font-size: 17px;
}

.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.pill,
.btn {
  padding: 8px 16px;
  border: 2px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-raised);
  color: var(--text);
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.pill.active {
  border-color: var(--accent);
  color: var(--accent);
}

.btn.main {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 16px;
}

.pill:disabled,
.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
}

.players {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.players li {
  display: grid;
  grid-template-columns: minmax(90px, 180px) 52px minmax(0, 1fr);
  gap: 12px;
  align-items: baseline;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
}

.players .away {
  opacity: 0.6;
}

.who {
  overflow-wrap: anywhere;
  font-weight: 700;
}

.count {
  color: var(--accent);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.titles {
  font-size: 14px;
}
</style>
