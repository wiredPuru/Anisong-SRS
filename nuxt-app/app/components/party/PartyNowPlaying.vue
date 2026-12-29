<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { downloadBlob, downloadSession, shotFileName } from "~/utils/partySongExport";
import { SONG_PART_RANGE } from "~/utils/partyOptions";
import { parsePartSeconds } from "~/utils/partySongPart";
import { teamEventStep } from "~/utils/partyTeamEvent";

const props = defineProps<{ state: PartyHostState }>();
const emit = defineEmits<{ command: [command: PartyHostCommand] }>();

const current = computed(() => props.state.queue[props.state.index] ?? null);
const position = computed(() => {
  const reported = props.state.position;
  return reported && current.value ? reported : null;
});
const { draft: options, update } = usePartyOptions(() => props.state, (command) => emit("command", command));
function setPartSeconds(input: HTMLInputElement) {
  const seconds = parsePartSeconds(input.value, SONG_PART_RANGE);
  if (seconds !== null) update({ songPart: { ...options.value.songPart, seconds } });
  input.value = String(options.value.songPart.seconds);
}
// Where in the song the part being played lies.
const partBand = computed(() => {
  const { part, duration } = position.value ?? {};
  return part && duration ? { left: `${(part.start / duration) * 100}%`, width: `${((part.end - part.start) / duration) * 100}%` } : null;
});
const progress = computed(() => {
  const p = position.value;
  return p && p.duration ? Math.min(1, p.currentTime / p.duration) : 0;
});
const blocked = computed(() => props.state.playing && position.value?.blocked);
// Asked to play, but the display has not said it is: the clip is loading.
const loading = computed(() => props.state.playing && Boolean(current.value) && !position.value?.playing && !position.value?.ended && !blocked.value);
const clipFailed = computed(() => Boolean(position.value?.failed));
// Loading or failed: the host gets a way out that does not need the display.
const stuck = computed(() => clipFailed.value || (loading.value && Boolean(position.value)));
// Every song and jump loads for a moment; only a wait worth acting on opens the box.
const SLOW_AFTER_MS = 4000;
const slow = ref(false);
watch([stuck, () => props.state.currentToken], ([waiting], _before, onCleanup) => {
  slow.value = false;
  if (!waiting) return;
  const timer = setTimeout(() => (slow.value = true), SLOW_AFTER_MS);
  onCleanup(() => clearTimeout(timer));
}, { immediate: true });
const canChangeSource = computed(() => (current.value?.cardId ?? 0) > 0);
const sourceNote = ref<string | null>(null);
const changing = ref(false);
watch(() => current.value?.cardId, () => (sourceNote.value = null));

async function changeSource() {
  if (changing.value) return;
  changing.value = true;
  sourceNote.value = null;
  try {
    const result = await $fetch<{ changed?: boolean }>("/api/party/host/command", { method: "POST", body: { type: "changeSource" } });
    sourceNote.value = result.changed ? "Switched to the next source for this song." : "This song has no other source to try.";
  } catch {
    sourceNote.value = "That didn't go through.";
  } finally {
    changing.value = false;
  }
}
const isVideo = computed(() => current.value?.video === true);
function nudge(seconds: number) {
  const at = position.value;
  if (!at) return;
  emit("command", { type: "seek", seconds: Math.min(Math.max(0, at.currentTime + seconds), at.duration ?? Infinity) });
}
const atStart = computed(() => props.state.index <= 0);
const atEnd = computed(() => !props.state.teamEvent && props.state.index >= props.state.queue.length - 1);
/** The draw, the winners and the final scores have no song to control. */
const held = computed(() => props.state.teamEvent !== null && props.state.teamEvent.phase !== "playing");
/** The winners and the final scores wait for the host; Next and Play move on from them. */
const eventStep = computed(() => teamEventStep(props.state.teamEvent));
const goOn = (command: PartyHostCommand) => emit("command", eventStep.value ? { type: "teamEvent", op: "continue" } : command);
const confirmingEnd = ref(false);

function seekFromBar(event: MouseEvent) {
  const duration = position.value?.duration;
  if (!duration) return;
  const bar = event.currentTarget as HTMLElement;
  const rect = bar.getBoundingClientRect();
  const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  emit("command", { type: "seek", seconds: Math.round(fraction * duration * 10) / 10 });
}

const skipSeconds = computed(() => (current.value ? skipTarget(position.value?.part?.end ?? position.value?.duration) : null));

function skipToEnd() {
  if (skipSeconds.value === null) return;
  emit("command", { type: "seek", seconds: skipSeconds.value, skip: true });
}

function endGame() {
  confirmingEnd.value = false;
  emit("command", { type: "summary", visible: true });
}

const shooting = ref(false);
const shotNote = ref<string | null>(null);
async function saveShot() {
  shooting.value = true;
  shotNote.value = null;
  try {
    const response = await fetch("/api/party/host/shot", { method: "POST" });
    if (response.ok) downloadBlob(await response.blob(), shotFileName(new Date()));
    else shotNote.value = ((await response.json()) as { statusMessage?: string }).statusMessage || "The picture could not be taken.";
  } catch {
    shotNote.value = "The picture could not be taken.";
  } finally {
    shooting.value = false;
  }
}

// Dragging the slider sends at most one change per 120ms, and always the last.
let volumeTimer: ReturnType<typeof setTimeout> | null = null;
let pendingVolume = 0;
function setSongVolume(volume: number) {
  pendingVolume = volume;
  if (volumeTimer) return;
  volumeTimer = setTimeout(() => {
    volumeTimer = null;
    emit("command", { type: "songVolume", volume: pendingVolume });
  }, 120);
}
</script>

<template>
  <div class="now-playing">
    <div class="np-head">
      <p class="np-count">{{ isVideo ? "Video" : "Song" }} {{ state.index + 1 }} of {{ state.queue.length }}</p>
      <span class="np-chips">
        <span v-if="clipFailed" class="np-chip chip-failed">Won't play</span>
        <span v-else-if="loading" class="np-chip chip-loading">Loading...</span>
      </span>
    </div>

    <p v-if="!position" class="np-notice">
      The display hasn't reported yet. Open the display screen and click Start.
    </p>
    <p v-else-if="blocked" class="np-notice" role="status">
      The display can't start playback. Tap or click the display screen.
    </p>
    <section v-if="state.summaryVisible" class="np-over" aria-labelledby="np-over-title">
      <h3 id="np-over-title" class="np-over-title">Game over</h3>
      <p class="np-over-text">The results are on the display and stay there until you start a new game.</p>
      <div class="np-over-actions">
        <button type="button" class="tbtn" :disabled="shooting" @click="saveShot">{{ shooting ? "Taking it..." : "Save screenshot" }}</button>
        <button type="button" class="tbtn" :disabled="!state.sessionSongs" @click="downloadSession">Export session</button>
        <button type="button" class="tbtn" @click="emit('command', { type: 'summary', visible: false })">Keep playing</button>
        <button type="button" class="tbtn" @click="emit('command', { type: 'clear' })">New game</button>
      </div>
      <p v-if="shotNote" class="np-over-text" role="alert">{{ shotNote }}</p>
    </section>
    <section v-if="eventStep" class="np-over" aria-labelledby="np-event-title">
      <h3 id="np-event-title" class="np-over-title">Team event over</h3>
      <p class="np-over-text">{{ eventStep.text }}</p>
      <button type="button" class="tbtn np-event-next" @click="emit('command', { type: 'teamEvent', op: 'continue' })">{{ eventStep.label }}</button>
    </section>
    <div class="np-progress">
      <button
        type="button"
        class="np-bar"
        :disabled="held || !position?.duration"
        aria-label="Seek"
        @click="seekFromBar"
      >
        <span class="np-bar-fill" :style="{ width: `${progress * 100}%` }" />
        <span v-if="partBand" class="np-bar-part" :style="partBand" />
      </button>
      <span class="np-time">{{ clockLabel(position?.currentTime) }} / {{ clockLabel(position?.duration) }}</span>
    </div>

    <div class="np-transport">
      <button type="button" class="tbtn tbtn-icon" aria-label="Previous song" :disabled="held || atStart" @click="emit('command', { type: 'previous' })">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 5 9 12l10 7z" /><path d="M5 5v14" /></svg>
        <span class="tooltip">Previous song &middot; P</span>
      </button>
      <button
        type="button"
        class="tbtn tbtn-icon tbtn-main"
        :aria-label="eventStep?.label ?? (state.playing ? 'Pause' : 'Play')"
        :disabled="held && !eventStep"
        @click="goOn({ type: state.playing ? 'pause' : 'play' })"
      >
        <svg v-if="state.playing" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
        <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="m7 4 13 8-13 8z" /></svg>
        <span class="tooltip">{{ eventStep?.label ?? (state.playing ? "Pause" : "Play") }} &middot; Space</span>
      </button>
      <button
        type="button"
        class="tbtn tbtn-icon"
        :aria-label="eventStep?.label ?? (atEnd ? 'End game' : 'Next song')"
        :disabled="(held && !eventStep) || (atEnd && state.summaryVisible)"
        @click="goOn({ type: 'next' })"
      >
        <svg v-if="atEnd" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V10" /><path d="M12 20V4" /><path d="M19 20v-7" /></svg>
        <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 10 7-10 7z" /><path d="M19 5v14" /></svg>
        <span class="tooltip">{{ eventStep ? `${eventStep.label} \u00B7 N` : atEnd ? "End game and show results" : "Next song \u00B7 N" }}</span>
      </button>
      <button
        type="button"
        class="tbtn tbtn-icon tbtn-reveal"
        :aria-label="isVideo ? 'Next question' : 'Reveal'"
        :disabled="held || state.phase === 'revealed'"
        @click="emit('command', { type: isVideo ? 'newRound' : 'reveal' })"
      >
        <svg v-if="isVideo" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.5-5.8" /><path d="M20 3v5h-5" /></svg>
        <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
        <span class="tooltip">{{ isVideo ? "Next question" : "Reveal" }} &middot; R</span>
      </button>
      <button v-if="!isVideo" type="button" class="tbtn tbtn-icon" aria-label="Skip to end" :disabled="held || skipSeconds === null" @click="skipToEnd">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 5 8 7-8 7z" /><path d="m11 5 8 7-8 7z" /><path d="M21 5v14" /></svg>
        <span class="tooltip">Skip to the last 3 seconds &middot; E</span>
      </button>
    </div>

    <!-- Below the controls, so it never moves them; mounted early so its count is right. -->
    <div v-if="stuck" v-show="clipFailed || slow" class="np-stuck" role="status">
      <p class="np-stuck-text">
        <template v-if="clipFailed">This clip won't play.</template>
        <ActivityStatus v-else label="Loading clip" :request-key="current?.cardId ?? 0" />
        <span class="np-stuck-source">
          {{ current?.kind === "audio" ? "Audio" : "Video" }}, {{ current?.origin === "local" ? "from a local file" : "streamed" }}
        </span>
      </p>
      <div class="np-stuck-actions">
        <button v-if="!clipFailed" type="button" class="tbtn" @click="emit('command', { type: 'pause' })">Cancel</button>
        <button v-if="!atEnd" type="button" class="tbtn" @click="emit('command', { type: 'next' })">Skip to next</button>
        <button type="button" class="tbtn" :disabled="!canChangeSource || changing" :title="canChangeSource ? '' : 'Songs added from outside your library have one source'" @click="changeSource">
          Change source
        </button>
      </div>
      <p v-if="sourceNote" class="np-stuck-note">{{ sourceNote }}</p>
    </div>
    <div v-if="isVideo" class="np-nudge">
      <button v-for="seconds in [-10, -5, 5, 10]" :key="seconds" type="button" class="tbtn" :disabled="!position" @click="nudge(seconds)">
        {{ seconds > 0 ? "+" : "−" }}{{ Math.abs(seconds) }}s
      </button>
    </div>

    <label class="np-volume">
      <span>Song volume</span>
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        aria-label="Song volume on the display"
        :value="state.songVolume"
        @input="setSongVolume(Number(($event.target as HTMLInputElement).value))"
      />
      <span class="np-volume-value">{{ Math.round(state.songVolume * 100) }}%</span>
    </label>

    <div class="np-options">
      <span class="np-toggle" data-palette-target="option-song-part" title="From the next song: a random part this long plays, then the song ends">
        <label class="np-toggle">
          <input
            type="checkbox"
            :checked="options.songPart.enabled"
            @change="update({ songPart: { ...options.songPart, enabled: ($event.target as HTMLInputElement).checked } })"
          />
          Random part
        </label>
        <PartyNumberInput
          class="np-part-seconds"
          inputmode="numeric"
          aria-label="Seconds of each song to play"
          :min="SONG_PART_RANGE.min"
          :max="SONG_PART_RANGE.max"
          :value="options.songPart.seconds"
          @change="setPartSeconds($event.target as HTMLInputElement)"
          @keydown.stop
        />
        seconds
      </span>
      <label class="np-toggle" data-palette-target="option-auto-advance" title="Go to the next song when one ends">
        <input
          type="checkbox"
          :checked="state.autoAdvance"
          @change="emit('command', { type: 'autoAdvance', enabled: ($event.target as HTMLInputElement).checked })"
        />
        Auto-next
      </label>
      <label v-if="!state.teamEvent" class="np-toggle" data-palette-target="option-buzzer" title="Players buzz in from their phones">
        <input
          type="checkbox"
          :checked="state.buzzerEnabled"
          @change="emit('command', { type: 'buzzer', enabled: ($event.target as HTMLInputElement).checked })"
        />
        Buzzer mode
      </label>
      <label v-if="!state.teamEvent" class="np-toggle" data-palette-target="option-typing" title="Players type the anime, song and artist instead of buzzing">
        <input
          type="checkbox"
          :checked="state.typingEnabled"
          @change="emit('command', { type: 'typing', enabled: ($event.target as HTMLInputElement).checked })"
        />
        AMQ mode
      </label>
      <label class="np-toggle" data-palette-target="option-vote-skip" title="Once a song is revealed, it skips when more than half the phones vote to">
        <input
          type="checkbox"
          :checked="state.voteSkip"
          @change="emit('command', { type: 'voteSkip', enabled: ($event.target as HTMLInputElement).checked })"
        />
        Vote to skip
      </label>
      <PartyClipSourcePicker />
      <PartyAddToDeck v-if="current && !isVideo" :card-id="current.cardId" />
      <span class="np-spacer" />
      <template v-if="state.teamEvent" />
      <template v-else-if="confirmingEnd && !state.summaryVisible">
        <span class="np-confirm">End the game and show the results?</span>
        <button type="button" class="link-btn danger" @click="endGame">End game</button>
        <button type="button" class="link-btn" @click="confirmingEnd = false">Keep playing</button>
      </template>
      <button v-else-if="!state.summaryVisible" type="button" class="link-btn" @click="confirmingEnd = true">End game</button>
    </div>
  </div>
</template>

<style scoped>
.now-playing {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.np-head {
  /* As tall as its chip, so the chip coming and going moves nothing. */
  min-height: 34px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.np-count {
  margin: 0;
  font-family: var(--font-display);
  font-size: 20px;
}

.np-chip {
  padding: 4px 12px;
  border-radius: var(--radius-pill);
  border: 2px solid;
  font-size: 13px;
  font-weight: 700;
}

.np-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip-loading {
  border-color: var(--accent-secondary);
  color: var(--accent-secondary);
}

.chip-failed {
  border-color: var(--fail);
  color: var(--fail);
}

.np-stuck {
  display: grid;
  gap: 8px;
  padding: 10px 14px;
  border: 2px solid var(--accent-secondary);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
}

.np-stuck-text,
.np-stuck-note {
  margin: 0;
  font-size: 14px;
}

.np-stuck-source,
.np-stuck-note {
  display: block;
  color: var(--muted);
  font-size: 13px;
}

.np-stuck-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.np-notice {
  margin: 0;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--muted);
  font-size: 14px;
}

.np-progress {
  display: flex;
  align-items: center;
  gap: 12px;
}

.np-bar {
  position: relative;
  flex: 1;
  height: 14px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-sunken);
  overflow: hidden;
  cursor: pointer;
}

.np-bar:disabled {
  cursor: default;
}

.np-bar-fill {
  position: absolute;
  inset: 0 auto 0 0;
  background: var(--accent);
}

/* The part that plays; the rest of the song dims around it. */
.np-bar-part {
  position: absolute;
  inset-block: 0;
  border-inline: 2px solid var(--text);
  box-shadow: 0 0 0 100vmax rgba(0, 0, 0, 0.55);
}

.np-time {
  font-variant-numeric: tabular-nums;
  color: var(--muted);
  font-size: 14px;
}

.np-transport {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 10px;
}

.tbtn {
  min-height: 52px;
  padding: 10px;
  border: 2px solid var(--accent-secondary);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--accent-secondary);
  font-family: var(--font-sans);
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
}

.tbtn:disabled {
  opacity: 0.45;
  cursor: default;
}

.tbtn-icon {
  position: relative;
  display: grid;
  place-items: center;
  padding: 0;
}

/* Dim the button, not its tooltip: a disabled icon still says which key it is. */
.tbtn-icon:disabled {
  opacity: 1;
}

.tbtn-icon:disabled::before {
  content: "";
  position: absolute;
  inset: -2px;
  border-radius: inherit;
  background: var(--surface);
  opacity: 0.55;
  pointer-events: none;
}

.tbtn-icon svg {
  width: 24px;
  height: 24px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.tbtn-main svg {
  fill: currentColor;
}

.tbtn .tooltip {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-raised);
  border: 1px solid var(--border);
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.15s ease;
  z-index: 5;
}

/* The last button sits at the card's edge, so its longer tooltip grows leftwards. */
.tbtn-icon:last-child .tooltip {
  left: auto;
  right: 0;
  transform: none;
}

.tbtn:hover .tooltip,
.tbtn:focus-visible .tooltip {
  opacity: 1;
  visibility: visible;
}

.tbtn-main {
  border-color: var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
}

.tbtn-reveal {
  border-color: var(--pass);
  color: var(--pass);
}

.np-nudge {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.np-nudge .tbtn {
  min-height: 40px;
  padding: 6px;
  font-size: 14px;
}

.np-volume {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  font-weight: 700;
}

.np-volume input {
  flex: 1;
  min-width: 120px;
  accent-color: var(--accent);
}

.np-volume-value {
  min-width: 3.5ch;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.np-options {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.np-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 700;
  font-size: 14px;
}

.np-part-seconds {
  width: 64px;
  padding: 4px 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  color: var(--text);
  font: inherit;
}

.np-spacer {
  flex: 1;
}

.np-over {
  padding: 14px 16px;
  border: 2px solid var(--star);
  border-radius: var(--radius);
}

.np-over-title,
.np-over-text {
  margin: 0;
}

.np-over-text {
  font-size: 14px;
}

.np-over-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 10px;
}

.np-over-actions .tbtn {
  min-height: 44px;
  padding: 6px 10px;
  font-size: 14px;
}

.np-event-next {
  width: 100%;
  min-height: 44px;
  margin-top: 10px;
  background: var(--accent);
  color: var(--accent-ink);
}

.np-confirm {
  font-size: 14px;
  font-weight: 700;
}

.link-btn {
  border: none;
  background: none;
  color: var(--accent-secondary);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.link-btn.danger {
  color: var(--fail);
}
</style>
