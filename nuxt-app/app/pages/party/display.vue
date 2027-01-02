<script setup lang="ts">
import type { PartyPositionReport } from "~/composables/usePartyDisplay";
import "~/assets/css/party-display-moe.css";
import "~/assets/css/party-display-themes.css";
import "~/assets/css/party-display-christmas.css";
import { takeDisplayShot } from "~/utils/displayShot";
import { downloadBlob, shotFileName } from "~/utils/partySongExport";
import { DEFAULT_BUBBLES } from "~/utils/partyOptions";
import { partyTheme, partyThemeFontsUrl } from "~/utils/partyThemes";
definePageMeta({ layout: "party" });
const { canUseRemote } = useNetworkMode();
const { state, connected, connect, reportPosition } = usePartyDisplay();
// The host picks the look; before the first state arrives the default applies.
const theme = computed(() => partyTheme(state.value?.theme));
// The theme's own faces; without them it falls back to the rounded body font
// already loaded app-wide.
const fontsUrl = computed(() => (canUseRemote.value ? partyThemeFontsUrl(theme.value.fonts) : null));
useHead(() => ({
  title: "GAQ Party",
  link: fontsUrl.value ? [{ rel: "stylesheet", href: fontsUrl.value }] : [],
}));

function onPosition(report: PartyPositionReport) {
  reportPosition(report);
}

// Browsers block audio until the page is clicked once, so the screen waits
// for that click before following the host at all.
const started = ref(false);
let startedAt = 0;
const player = ref<{ unlock: () => void } | null>(null);
const lobbyMusic = ref<{ unlock: () => void } | null>(null);
const idleEffects = { blur: 0, pixelate: 0, decay: false, decaySeconds: 0, muted: false, picture: "video" as const };

const { isFullscreen, enter, toggle } = usePartyFullscreen();
// The same Ambient preference Study uses, kept by this screen's own browser.
const { enabled: ambient, refresh: readAmbient, setEnabled: setAmbient } = useAmbientPreference();
const { scores, pops } = usePartySettledScores(state);
const { editing: arranging, settings, guides, category, selected } = usePartyLayout();
// The results replace the song's own cards; while arranging, everything stays in reach.
const resultsOnly = computed(() => Boolean(state.value?.summary) && !arranging.value);
const showSummary = computed(() => started.value && Boolean(state.value?.summary || (arranging.value && category.value === 'results')));
// The player shows the real hints card while a lightning hint round is guessing.
const hintsOnScreen = computed(() => Boolean(state.value?.item && state.value.lightning?.hints && state.value.phase === "guessing"));

function start() {
  // Both media elements must receive play() while this click is still active.
  player.value?.unlock();
  lobbyMusic.value?.unlock();
  started.value = true;
  startedAt = Date.now();
  // The same click that unlocks audio is the gesture full screen needs.
  void enter();
  connect();
}

// The host asks for a picture of this screen. The first number seen is not a request.
watch(() => state.value?.shotSeq ?? null, async (seq, previous) => {
  if (seq === null || previous === null || !started.value) return;
  const picture = await takeDisplayShot().catch(() => null);
  await $fetch("/api/party/display/shot", { method: "POST", query: { seq }, body: picture ?? undefined, headers: { "content-type": "application/octet-stream" } }).catch(() => {});
});

const shooting = ref(false);
const shotFailed = ref(false);
async function saveShot() {
  shooting.value = true;
  shotFailed.value = false;
  try {
    downloadBlob(await takeDisplayShot(), shotFileName(new Date()));
  } catch {
    shotFailed.value = true;
  } finally {
    shooting.value = false;
  }
}

const IDLE_MS = 2000;
const pointerActive = ref(false);
let idleTimer: ReturnType<typeof setTimeout> | undefined;

function onPointerMove() {
  pointerActive.value = true;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => (pointerActive.value = false), IDLE_MS);
}

// Clicking empty screen while arranging puts every piece back in play.
function onPointerDown(event: PointerEvent) {
  if (!arranging.value || !selected.value) return;
  if (event.target instanceof Element && event.target.closest(".layout-frame, .layout-toolbar, .display-buttons")) return;
  selected.value = null;
}

// A tap in the middle of the screen pauses or resumes. It waits out the
// double-click window so a full-screen double-click does not also pause.
const TAP_WAIT_MS = 260;
let tapTimer: ReturnType<typeof setTimeout> | undefined;
function onClick(event: MouseEvent) {
  if (!started.value || arranging.value || Date.now() - startedAt < 600) return;
  if (event.target instanceof Element && event.target.closest("button, a, input, .display-buttons, .layout-toolbar")) return;
  const { innerWidth, innerHeight } = window;
  const inMiddle = event.clientX > innerWidth * 0.2 && event.clientX < innerWidth * 0.8 && event.clientY > innerHeight * 0.2 && event.clientY < innerHeight * 0.8;
  if (!inMiddle) return;
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => void $fetch("/api/party/display/toggle-play", { method: "POST" }).catch(() => {}), TAP_WAIT_MS);
}

function onDoubleClick(event: MouseEvent) {
  clearTimeout(tapTimer);
  // A double-click on "Click to start" would otherwise leave full screen the
  // moment its first click entered it.
  if (!started.value || arranging.value || Date.now() - startedAt < 600) return;
  if (event.target instanceof Element && event.target.closest(".display-buttons, .layout-toolbar")) return;
  void toggle();
}

function onKeydown(event: KeyboardEvent) {
  if (!started.value || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"))) return;
  const key = event.key.toLowerCase();
  if (key === "f") {
    event.preventDefault();
    void toggle();
  } else if (key === "a") {
    event.preventDefault();
    setAmbient(!ambient.value);
  } else if (key === "l") {
    event.preventDefault();
    arranging.value = !arranging.value;
    selected.value = null;
  } else if (key === "escape" && arranging.value) {
    event.preventDefault();
    // One piece being edited steps back to the full view first.
    if (selected.value) selected.value = null;
    else arranging.value = false;
  }
}

// A short two-note chime when a phone buzzes in. Generated, so there is no
// sound file to ship, and only after Start, when the page may play audio.
let chime: AudioContext | null = null;
function playBuzzChime() {
  try {
    chime ??= new AudioContext();
    const at = chime.currentTime;
    for (const [offset, frequency] of [[0, 880], [0.12, 1320]] as const) {
      const osc = chime.createOscillator();
      const gain = chime.createGain();
      osc.type = "square";
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.15, at + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, at + offset + 0.2);
      osc.connect(gain).connect(chime.destination);
      osc.start(at + offset);
      osc.stop(at + offset + 0.22);
    }
  } catch {
    // No Web Audio: the name on screen is enough.
  }
}

watch(() => state.value?.buzz.answering ?? null, (name, previous) => {
  if (started.value && name && name !== previous) playBuzzChime();
});

onMounted(() => {
  readAmbient();
  window.addEventListener("keydown", onKeydown);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  clearTimeout(idleTimer);
  clearTimeout(tapTimer);
});
</script>

<template>
  <main
    class="display"
    :style="{ '--panel-shadow': (state?.textShadow ?? 0) / 100 }"
    :class="[theme.rootClass, { 'song-artist-colors': state?.songArtistColors, 'is-started': started, 'is-lobby': !started || !state?.item, 'is-idle': started && !pointerActive && !arranging }]"
    @mousemove="onPointerMove"
    @pointerdown="onPointerDown"
    @click="onClick"
    @dblclick="onDoubleClick"
  >
    <PartyThemeDecor :decor="theme.decor" :snow="state?.snow ?? false" :lobby="!started || !state?.item" />

    <button v-if="!started" type="button" class="display-start" @click="start">
      <MascotKai pose="wave" size="hero" />
      <span class="kai-banner kai-banner-pass display-start-banner">Click to start</span>
      <span class="display-hint">Starting lets this screen play sound for the game.</span>
    </button>

    <PartyDisplayPlayer
      ref="player"
      v-show="started && Boolean(state?.item)"
      :token="state?.item?.token ?? ''"
      :upcoming="state?.upcoming ?? []"
      :kind="state?.item?.kind ?? 'video'"
      :playing="state?.playing ?? false"
      :start-at="state?.startAt ?? 0"
      :seek-to="state?.seekTo ?? null"
      :seek-seq="state?.seekSeq ?? 0"
      :start-fraction="state?.startFraction ?? 0"
      :part-seconds="state?.partSeconds ?? null"
      :effects="state?.effects ?? idleEffects"
      :revealed="state?.phase === 'revealed'"
      :volume="state?.songVolume ?? 1"
      :lightning="state?.lightning ?? null"
      :ambient="ambient"
      :censor="state?.censor ?? null"
      :clear-from="state?.clearFrom ?? 0"
      :bubbles="state?.bubbles ?? DEFAULT_BUBBLES"
      @position="onPosition"
    />

    <template v-if="started && state?.item">
      <PartyLayoutFrame v-if="state.stake && !resultsOnly" piece="stake">
        <PartyStakeBadge :stake="state.stake" />
      </PartyLayoutFrame>
      <PartyLayoutFrame v-if="state.choices && !state.answer && !resultsOnly" piece="choices">
        <PartyChoices :question="state.choices.question" :options="state.choices.options" :variant="settings.choiceStyle" />
      </PartyLayoutFrame>
      <PartyLayoutFrame v-if="state.answer && !resultsOnly" piece="reveal">
        <PartyRevealOverlay :answer="state.answer" :also-used="state.alsoUsed" :note="state.themeNote" :owner="state.lootOwner" />
      </PartyLayoutFrame>
      <PartyLayoutFrame v-if="state.showList && !resultsOnly" piece="showList">
        <PartyShowList :key="state.item.token" :shows="state.showList.shows" :line="state.showList.line" />
      </PartyLayoutFrame>
    </template>

    <div v-else-if="started" class="display-waiting">
      <MascotKai pose="sleepy" size="hero" />
      <h1 class="kai-banner kai-banner-neutral">Waiting for the host</h1>
      <p class="display-hint">
        {{ connected ? "The game starts on this screen once the host begins." : "Connecting to the party server..." }}
      </p>
      <div v-if="state?.join" class="display-join">
        <p class="display-join-label">Join on your phone</p>
        <p v-for="url in state.join.urls" :key="url" class="display-join-url" :class="{ long: url.length > 30 }"><PartyCopyLink :url="url" /></p>
      </div>
    </div>

    <PartyRoundSummary v-if="showSummary" :summary="state?.summary ?? SAMPLE_SUMMARY" :sample="!state?.summary" />

    <PartyDisplaySkip v-if="started" :skip-seq="state?.skipSeq ?? null" :arranging="arranging" />

    <PartyScorePops v-if="started" :pops="pops" />

    <template v-if="started && state">
      <PartyDisplayOverlays
        :scoreboard="resultsOnly ? null : (scores?.scoreboard ?? null)"
        :round-points="scores?.token ? scores.roundPoints : []"
        :skip-vote="state.skipVote"
        :rules="resultsOnly ? null : state.rules"
        :rule-colors="state.ruleColors"
        :rules-size="state.rulesSize"
        :banner="state.banner"
        :team-event="state.teamEvent?.phase === 'playing' ? state.teamEvent : null"
        :join="state.item && !state.answer && !resultsOnly ? state.join : null"
        :answering="state.item ? state.buzz.answering : null"
        :waiting="state.item ? state.buzz.waiting : []"
        :arranging="arranging"
      />
    </template>

    <PartyLootStage v-if="started && state?.loot && !arranging" :join="state.join" />

    <PartyTeamStage v-if="started && state?.teamEvent && state.teamEvent.phase !== 'playing' && !arranging" :event="state.teamEvent" />

    <!-- Stand-ins for pieces with nothing on screen, only while arranging. -->
    <template v-if="started && arranging">
      <PartyLayoutFrame v-if="!state?.answer" piece="reveal">
        <PartyRevealOverlay :answer="SAMPLE_ANSWER" />
      </PartyLayoutFrame>
      <PartyLayoutFrame v-if="!state?.showList" piece="showList">
        <PartyShowList :shows="SAMPLE_SHOWS" :line="0" />
      </PartyLayoutFrame>
      <PartyLayoutFrame v-if="!state?.stake" piece="stake">
        <PartyStakeBadge :stake="SAMPLE_STAKE" />
      </PartyLayoutFrame>
      <PartyLayoutFrame v-if="!(state?.choices && !state?.answer)" piece="choices">
        <PartyChoices :question="SAMPLE_CHOICES.question" :options="SAMPLE_CHOICES.options" :variant="settings.choiceStyle" />
      </PartyLayoutFrame>
      <PartyLayoutFrame v-if="!hintsOnScreen" piece="hints">
        <PartyLightningHintsCard :hints="SAMPLE_HINTS" />
      </PartyLayoutFrame>
    </template>

    <PartyLobbyMusic
      ref="lobbyMusic"
      :music="started && state ? state.music : { enabled: false, volume: 0 }"
      :song-playing="Boolean(state?.item && state.playing)"
    />

    <div v-if="started && arranging" class="display-grid" :style="{ '--grid-step': `${settings.gridStep * 100}%`, '--grid-strength': settings.gridStep < 0.02 ? 0.45 : 1 }" aria-hidden="true" />
    <div v-if="arranging && guides.x !== null" class="display-guide across" :style="{ left: `${guides.x * 100}%` }" aria-hidden="true" />
    <div v-if="arranging && guides.y !== null" class="display-guide down" :style="{ top: `${guides.y * 100}%` }" aria-hidden="true" />

    <PartyLayoutToolbar v-if="started && arranging" @done="arranging = false" />

    <div v-if="started" class="display-buttons">
      <button
        v-if="state?.summary && !arranging"
        type="button"
        class="display-button"
        :disabled="shooting"
        :aria-label="shotFailed ? 'This browser could not take the picture' : 'Save a picture of the results'"
        :title="shotFailed ? 'This browser could not take the picture' : 'Save a picture of the results'"
        @click="saveShot"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
          <circle cx="12" cy="13" r="3.4" />
        </svg>
      </button>
      <button
        v-if="!arranging"
        type="button"
        class="display-button"
        aria-label="Arrange the screen (L)"
        title="Arrange the screen (L)"
        @click="arranging = true"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z" />
        </svg>
      </button>
      <button
        type="button"
        class="display-button"
        :class="{ on: ambient }"
        :aria-label="ambient ? 'Ambient glow on (A)' : 'Ambient glow off (A)'"
        :title="ambient ? 'Ambient glow on (A)' : 'Ambient glow off (A)'"
        :aria-pressed="ambient"
        @click="setAmbient(!ambient)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
          <circle cx="12" cy="12" r="3.2" />
        </svg>
      </button>
      <button
        type="button"
        class="display-button"
        :aria-label="isFullscreen ? 'Exit full screen (F)' : 'Full screen (F)'"
        :title="isFullscreen ? 'Exit full screen (F)' : 'Full screen (F)'"
        @click="toggle"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path v-if="isFullscreen" d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
          <path v-else d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </svg>
      </button>
    </div>
  </main>
</template>

<style scoped>
.display {
  /* The screen is watched for the clip, so its panels let more of it through. */
  --glass-surface-panel: var(--glass-surface-display);
  position: relative;
  min-height: 100vh;
  overflow: hidden;
}

.display-grid {
  /* Lines this close together would hide the picture at full strength. */
  --grid-line: color-mix(in srgb, var(--accent) calc(var(--grid-strength) * 100%), transparent);
  position: absolute;
  inset: 0;
  /* Under the pieces and toolbar, never catching the pointer. */
  z-index: 0;
  pointer-events: none;
  background-image:
    linear-gradient(to right, var(--grid-line) 0 1px, transparent 1px),
    linear-gradient(to bottom, var(--grid-line) 0 1px, transparent 1px),
    linear-gradient(to right, var(--text) 0 2px, transparent 2px),
    linear-gradient(to bottom, var(--text) 0 2px, transparent 2px);
  background-size: var(--grid-step) var(--grid-step), var(--grid-step) var(--grid-step), 50% 50%, 50% 50%;
  background-position: 0 0, 0 0, calc(50% - 1px) 0, 0 calc(50% - 1px);
  background-repeat: repeat, repeat, no-repeat, no-repeat;
  opacity: 0.35;
}

.display-guide {
  position: absolute;
  z-index: var(--z-chrome);
  background: var(--star);
  pointer-events: none;
}

.display-guide.across {
  top: 0;
  bottom: 0;
  width: 2px;
  margin-left: -1px;
}

.display-guide.down {
  left: 0;
  right: 0;
  height: 2px;
  margin-top: -1px;
}

.display.is-started {
  height: 100vh;
}

.display.is-idle {
  cursor: none;
}

.display-buttons {
  position: absolute;
  right: clamp(12px, 2vw, 2.22vh);
  bottom: clamp(12px, 2vh, 2.22vh);
  z-index: var(--z-chrome);
  display: flex;
  gap: 12px;
}

.display-button {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  padding: 0;
  border: 2px solid var(--outline);
  border-radius: var(--radius-pill);
  background: var(--glass-surface-panel);
  color: var(--text);
  cursor: pointer;
  transition: opacity 0.3s ease;
}

.display-button.on {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-ink);
}

.display-button svg {
  width: 24px;
  height: 24px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.display.is-idle .display-button:not(:focus-visible) {
  opacity: 0;
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .display-button {
    transition: none;
  }
}

.display-start,
.display-waiting {
  width: 100%;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 24px;
  padding: 24px;
  text-align: center;
}

.display-start {
  border: none;
  background: transparent;
  color: inherit;
  font-family: inherit;
  cursor: pointer;
}

.display-start-banner,
.display-waiting h1 {
  font-size: clamp(24px, 4vw, 5.19vh);
}

.display-join {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: clamp(14px, 2vw, 2.59vh) clamp(20px, 3vw, 4.07vh);
  border: 3px solid var(--outline);
  border-radius: var(--radius);
  background: var(--glass-surface-panel);
}

.display-join p {
  margin: 0;
}

.display-join-label {
  color: var(--muted);
  font-size: clamp(14px, 1.6vw, 2.22vh);
  font-weight: 700;
}

.display-join-url {
  font-family: var(--font-display);
  font-size: clamp(22px, 3vw, 4.44vh);
}

.display-join-url.long {
  font-size: clamp(16px, 2.6vw, 3.8vh);
  text-align: center;
}

.display-hint {
  margin: 0;
  color: var(--muted);
  font-size: clamp(14px, 1.6vw, 2.04vh);
}
</style>
