<script setup lang="ts">
import { dryTiersNote, DEFAULT_AMOUNT, ENDLESS_TIERS, forLibrary, parseAmount, tickedTiers, TIER_LABELS, tierShare, toggleTier, type PartyDifficulties, type PartyEndlessTier } from "~/utils/endlessDifficulties";
import type { PartyEndless, PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import type { PartyEndlessSource } from "~/components/party/partyEndlessSource";
import { SONG_POPULARITIES, toPresetSettings, type SongPopularity, type EndlessPreset, type EndlessPresetSettings } from "~/utils/endlessPresets";
import { readStoredFilters } from "~/utils/studyFilters";

const props = defineProps<{ state: PartyHostState; source: PartyEndlessSource }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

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

const difficulties = ref<PartyDifficulties>(props.state.endless ? props.state.endless.difficulties : { easy: DEFAULT_AMOUNT });
const downloadedOnly = ref(props.state.endless?.downloadedOnly ?? false);
// The filters panel on the page has this switch too.
watch(() => props.state.endless?.downloadedOnly, (value) => {
  if (value !== undefined) downloadedOnly.value = value;
});
const popularity = ref<SongPopularity>(props.state.endless?.popularity ?? "any");
const popularityHint = computed(() => SONG_POPULARITIES.find(({ id }) => id === popularity.value)!.hint);
const { offlineMode } = useNetworkMode();
const outsideLibrary = ref(props.state.endless?.outsideLibrary ?? false);
const outsideBlocked = computed(() => offlineMode.value === true);
const running = computed(() => props.state.endless !== null);
const tiers = computed(() => ENDLESS_TIERS.filter((tier) => outsideLibrary.value || tier !== "veryEasy"));
const ticked = computed(() => tickedTiers(difficulties.value));
const mixed = computed(() => ticked.value.length > 1);
const hint = computed(() => {
  const [only] = ticked.value;
  if (!only) return outsideLibrary.value ? "Any song, including ones with no difficulty rating." : "Any anime in the pool, no weighting.";
  if (!mixed.value) return outsideLibrary.value ? HINTS[only].catalog : HINTS[only].library;
  const chance = "Each song rolls its difficulty by these shares.";
  return outsideLibrary.value ? chance : `${chance} By popularity: Easy is the top 500 anime, Medium is 500-1000, Hard is the rest.`;
});
const dryNote = computed(() => dryTiersNote(props.state.endless?.dryTiers ?? [], props.state.endless?.difficulties ?? null));

const download = ref<{ partyAutoDownload: boolean; hasDownloadFolder: boolean } | null>(null);
const downloadError = ref<string | null>(null);

onMounted(async () => {
  try {
    download.value = await $fetch("/api/party/host/download-setting");
  } catch {
    download.value = null;
  }
});

async function setDownloadSongs(enabled: boolean) {
  downloadError.value = null;
  try {
    const result = await $fetch<{ partyAutoDownload: boolean }>("/api/party/host/download-setting", { method: "POST", body: { enabled } });
    if (download.value) download.value = { ...download.value, partyAutoDownload: result.partyAutoDownload };
  } catch {
    downloadError.value = "Couldn't save that setting.";
  }
}

type Settings = Pick<PartyEndless, "difficulties" | "downloadedOnly" | "outsideLibrary" | "popularity">;
const catalogNote = computed(() => (props.state.endless?.outsideLibrary ? (props.state.endless.catalogNote ?? null) : null));
const notApplied = computed(() => catalogNote.value?.notApplied ?? []);
const settings = computed<Settings>(() => ({ difficulties: difficulties.value, downloadedOnly: downloadedOnly.value, outsideLibrary: outsideLibrary.value, popularity: popularity.value }));
const needsDeck = computed(() => !outsideLibrary.value && props.source.scope === null);

function send(config: Settings | null, source: PartyEndlessSource = props.source) {
  if (config === null) {
    emit("command", { type: "endless", config: null });
    return;
  }
  emit("command", {
    type: "endless",
    config: { ...config, scope: source.scope ?? { type: "all" }, filtered: Boolean(source.filters) },
    ...(source.filters ? { filters: source.filters } : {}),
  });
}

// While running, a change replaces the songs still to come. Source and filter
// changes are re-sent by the dashboard, so they apply with this panel closed.
function resend() {
  if (running.value && !needsDeck.value) send(settings.value);
}

function choose(next: PartyDifficulties) {
  difficulties.value = next;
  resend();
}

const { sourceType, selectedDeck, deckQuery, filters, endlessSource, sentSource } = usePartyNewGame();
const presetSettings = computed<EndlessPresetSettings | null>(() =>
  needsDeck.value
    ? null
    : toPresetSettings({
        ...settings.value,
        deckId: sourceType.value === "created" ? (selectedDeck.value?.id ?? null) : null,
        filters: filters.value,
      }),
);

/** Puts a saved setup on screen, New game's source and filters included, and on to a running playlist. */
function applyPreset({ settings: saved, deck }: EndlessPreset) {
  difficulties.value = saved.difficulties && { ...saved.difficulties };
  downloadedOnly.value = saved.downloadedOnly;
  outsideLibrary.value = saved.outsideLibrary;
  popularity.value = saved.popularity;
  sourceType.value = saved.deckId === null ? "all" : "created";
  selectedDeck.value = deck && { ...deck };
  deckQuery.value = deck?.label ?? "";
  filters.value = structuredClone(readStoredFilters(JSON.stringify(saved.filters ?? {})));
  if (!running.value) return;
  // A deleted deck leaves no source to send, so the playlist keeps its old one.
  sentSource.value = JSON.stringify(endlessSource.value);
  if (saved.outsideLibrary || endlessSource.value.scope) send(settings.value, endlessSource.value);
}

function setPopularity(value: SongPopularity) {
  popularity.value = value;
  resend();
}

function setAmount(tier: PartyEndlessTier, input: HTMLInputElement) {
  const amount = parseAmount(input.value);
  if (amount === null) input.value = String(difficulties.value![tier]);
  else choose({ ...difficulties.value, [tier]: amount });
}

function setDownloaded(value: boolean) {
  downloadedOnly.value = value;
  resend();
}

function setOutside(value: boolean) {
  outsideLibrary.value = value;
  if (!value) difficulties.value = forLibrary(difficulties.value);
  resend();
}
</script>

<template>
  <section class="endless" aria-labelledby="endless-title">
    <div class="endless-head">
      <h2 id="endless-title" class="endless-title">Endless playlist</h2>
      <span v-if="running" class="running-chip">Running</span>
    </div>
    <p class="endless-note">
      Keeps adding songs as you play, and holds a show back for a good while once it has played.
      It draws from the source and filters set above in New game.
    </p>
    <PartyEndlessPresets
      :current="presetSettings"
      :current-deck="selectedDeck?.label ?? null"
      :running="running"
      :offline="outsideBlocked"
      @apply="applyPreset"
    />
    <template v-if="state.endless?.filtered || source.filters">
      <p class="endless-hint">
        {{
          outsideLibrary
            ? "Filters are on: only songs from matching anime in the whole catalog are used."
            : "Filters are on: only songs from matching anime are used."
        }}
      </p>
      <p v-if="outsideLibrary && notApplied.length" class="endless-hint">
        Not applied to songs outside your library: {{ notApplied.join(", ") }}.
      </p>
    </template>
    <p v-if="catalogNote?.unknownLabels.length" class="endless-hint">
      AnisongDB doesn't know {{ catalogNote.unknownLabels.join(", ") }}, so {{ catalogNote.unknownLabels.length === 1 ? "it was" : "they were" }} left out.
    </p>
    <PartyEndlessMatches v-if="catalogNote" :note="catalogNote" />

    <label class="endless-check">
      <input type="checkbox" :checked="outsideLibrary" :disabled="outsideBlocked && !outsideLibrary" @change="setOutside(($event.target as HTMLInputElement).checked)" />
      Songs outside my cards and decks
    </label>
    <p v-if="outsideBlocked" class="endless-hint">Songs outside your library need online mode.</p>
    <p class="endless-hint">
      {{ outsideLibrary ? "Random songs from the whole AnisongDB catalog, picked by anime popularity and AMQ's guess rate, 5 at a time." : "Only songs you have cards for." }}
    </p>

    <template v-if="outsideLibrary && download">
      <label class="endless-check">
        <input type="checkbox" :checked="download.partyAutoDownload" @change="setDownloadSongs(($event.target as HTMLInputElement).checked)" />
        Download these songs to my library
      </label>
      <p class="endless-hint">
        {{
          !download.partyAutoDownload
            ? "Songs only stream and may be dropped from the cache."
            : download.hasDownloadFolder
              ? "Each queued song is saved to your default download folder."
              : "Set a default download folder in Settings first, or songs will keep streaming."
        }}
      </p>
      <p v-if="downloadError" class="endless-hint" role="alert">{{ downloadError }}</p>
    </template>

    <div class="levels" role="group" aria-label="Difficulty">
      <button
        v-for="tier in tiers"
        :key="tier"
        type="button"
        class="level-pill"
        :class="{ active: ticked.includes(tier) }"
        :aria-pressed="ticked.includes(tier)"
        @click="choose(toggleTier(difficulties, tier))"
      >
        {{ TIER_LABELS[tier] }}
      </button>
      <button type="button" class="level-pill" :class="{ active: difficulties === null }" :aria-pressed="difficulties === null" @click="choose(null)">Random</button>
    </div>
    <p v-if="difficulties && !mixed" class="endless-hint">Pick more than one to mix them.</p>
    <div v-if="mixed" class="amounts">
      <label v-for="tier in ticked" :key="tier" class="amount-field">
        <span>{{ TIER_LABELS[tier] }}</span>
        <input type="number" min="1" max="100" step="1" :value="difficulties![tier]" @change="setAmount(tier, $event.target as HTMLInputElement)" />
        <span class="amount-share">{{ tierShare(difficulties, tier) }}%</span>
      </label>
    </div>
    <p class="endless-hint">{{ hint }}</p>
    <p v-if="running" class="endless-hint">Any change here replaces the songs still to come. Songs you added by hand stay.</p>
    <p v-if="dryNote" class="endless-hint" role="status">{{ dryNote }}</p>
    <p v-if="catalogNote?.rankingUnavailable && difficulties !== null" class="endless-hint" role="status">
      Popularity ranking unavailable, using guess rate only.
    </p>

    <div class="levels" role="group" aria-label="Song popularity">
      <span class="levels-label">Song popularity</span>
      <button
        v-for="level in SONG_POPULARITIES"
        :key="level.id"
        type="button"
        class="level-pill"
        :class="{ active: popularity === level.id }"
        :aria-pressed="popularity === level.id"
        @click="setPopularity(level.id)"
      >
        {{ level.label }}
      </button>
    </div>
    <p class="endless-hint">{{ popularityHint }}{{ popularity === "any" ? "" : " Insert songs rarely have a count, so few come up." }}</p>
    <PartyEndlessPopularityNote :endless="state.endless" />

    <label v-if="!outsideLibrary" class="endless-check">
      <input type="checkbox" :checked="downloadedOnly" @change="setDownloaded(($event.target as HTMLInputElement).checked)" />
      Only songs I've downloaded
    </label>
    <p v-if="!outsideLibrary" class="endless-hint">
      {{ downloadedOnly ? "Songs without a local file are skipped." : "Songs that aren't downloaded stream from the clip source." }}
    </p>

    <div class="actions">
      <button v-if="!running" type="button" class="start-btn" @click="send(settings)" :disabled="needsDeck">
        {{ state.queue.length ? "Start endless" : "Start endless game" }}
      </button>
      <button v-else type="button" class="stop-btn" @click="send(null)">Stop endless</button>
    </div>
  </section>
</template>

<style scoped>
.endless {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.endless-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.endless-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 18px;
}

.running-chip {
  padding: 2px 10px;
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-ink);
  font-size: 12px;
  font-weight: 700;
}

.endless-note,
.endless-hint {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.levels,
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.levels {
  align-items: center;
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

.endless-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
}

.start-btn,
.stop-btn {
  padding: 8px 18px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--accent);
  font-family: var(--font-sans);
  font-weight: 700;
  cursor: pointer;
}

.start-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.start-btn {
  background: var(--accent);
  color: var(--accent-ink);
}

.stop-btn {
  background: transparent;
  color: var(--accent);
}
</style>
