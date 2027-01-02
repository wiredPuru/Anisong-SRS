<script setup lang="ts">
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { buzzMarks, buzzToScore, hostBarStatus, hostMainStep, MAIN_SETTLE_MS } from "~/utils/partyHostBar";
import { downloadBlob, shotFileName } from "~/utils/partySongExport";
import { teamEventStep } from "~/utils/partyTeamEvent";

/** The playback controls along the bottom. Anything that comes up sits above them, so the buttons never move. */
const props = defineProps<{ state: PartyHostState; error: string | null }>();
const emit = defineEmits<{ command: [command: PartyHostCommand]; scoreboard: [] }>();
const exportOpen = usePartyExport();

const current = computed(() => props.state.queue[props.state.index] ?? null);
const position = computed(() => {
  const reported = props.state.position;
  return reported && current.value ? reported : null;
});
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

const main = computed(() => hostMainStep(props.state));
let settledAt = 0;
watch(() => [main.value?.id, props.state.currentToken].join(), () => (settledAt = Date.now() + MAIN_SETTLE_MS));
function pressMain() {
  if (main.value && Date.now() >= settledAt) emit("command", main.value.command);
}

const buzz = computed(() => buzzToScore(props.state));
const marks = computed(() => (buzz.value ? buzzMarks(props.state, buzz.value.id) : []));
const step = computed(() => props.state.points.other.step);
function adjust(delta: number) {
  if (buzz.value) emit("command", { type: "score", op: "adjust", id: buzz.value.id, delta });
}

const count = computed(() => {
  const number = props.state.index + 1;
  const kind = isVideo.value ? "Video" : "Song";
  return props.state.endless ? `${kind} ${number}` : `${kind} ${number} of ${props.state.queue.length}`;
});
const status = computed(() => (loading.value && position.value ? "Loading" : hostBarStatus(props.state)));

function seekFromBar(event: MouseEvent) {
  const duration = position.value?.duration;
  if (!duration) return;
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  emit("command", { type: "seek", seconds: Math.round(fraction * duration * 10) / 10 });
}

const skipSeconds = computed(() => (current.value ? skipTarget(position.value?.part?.end ?? position.value?.duration) : null));
function skipToEnd() {
  if (skipSeconds.value !== null) emit("command", { type: "seek", seconds: skipSeconds.value, skip: true });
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
/** A phone has no room for the slider until it is asked for. */
const volumeOpen = ref(false);
</script>

<template>
  <section class="bar" aria-label="Playback" data-palette-target="now-playing">
    <p v-if="error" class="strip strip-bad" role="alert">{{ error }}</p>
    <p v-if="!position && !held" class="strip">The display hasn't reported yet. Open the display screen and click Start.</p>
    <p v-else-if="blocked" class="strip strip-bad" role="status">The display can't start playback. Tap or click the display screen.</p>

    <!-- Mounted from the start of the wait, so its count is right when it shows. -->
    <div v-if="stuck" v-show="clipFailed || slow" class="strip" :class="{ 'strip-bad': clipFailed }" role="status">
      <span v-if="clipFailed">This clip won't play.</span>
      <ActivityStatus v-else label="Loading clip" :request-key="current?.cardId ?? 0" />
      <small>{{ current?.kind === "audio" ? "Audio" : "Video" }}, {{ current?.origin === "local" ? "from a local file" : "streamed" }}</small>
      <button v-if="!clipFailed" type="button" class="chip-btn" @click="emit('command', { type: 'pause' })">Cancel</button>
      <button v-if="!atEnd" type="button" class="chip-btn" @click="emit('command', { type: 'next' })">Skip to next</button>
      <button type="button" class="chip-btn" :disabled="!canChangeSource || changing" :title="canChangeSource ? '' : 'Songs added from outside your library have one source'" @click="changeSource">Change source</button>
      <small v-if="sourceNote">{{ sourceNote }}</small>
    </div>

    <div v-if="state.summaryVisible" class="strip strip-star">
      <strong>Game over.</strong>
      <span>The results stay on the display until you start a new game.</span>
      <button type="button" class="chip-btn" :disabled="shooting" @click="saveShot">{{ shooting ? "Taking it..." : "Save screenshot" }}</button>
      <button type="button" class="chip-btn" :disabled="!state.sessionSongs" @click="exportOpen = true">Export session</button>
      <button type="button" class="chip-btn" @click="emit('command', { type: 'clear' })">New game</button>
      <small v-if="shotNote" role="alert">{{ shotNote }}</small>
    </div>
    <div v-else-if="held" class="strip strip-star">
      <strong>Team event</strong>
      <span>{{ eventStep?.text ?? "Draw the teams, then start it from the scoreboard." }}</span>
      <button v-if="!eventStep" type="button" class="chip-btn" @click="emit('scoreboard')">Open teams</button>
    </div>

    <div v-if="buzz && !held" class="strip strip-buzz" role="group" :aria-label="`Points for ${buzz.name}`">
      <strong class="buzz-name">{{ buzz.name }}</strong>
      <span class="buzz-what" role="status">{{ buzz.answering ? "buzzed" : "got it" }}</span>
      <button
        v-for="item in marks"
        :key="item.mark"
        type="button"
        class="chip-btn mark"
        :class="{ on: item.on }"
        :aria-pressed="item.on"
        @click="emit('command', { type: 'score', op: 'mark', id: buzz.id, mark: item.mark, on: !item.on })"
      >{{ item.label }} +{{ item.points }}</button>
      <button type="button" class="chip-btn mark" :aria-label="`Take ${step} from ${buzz.name}`" @click="adjust(-step)">−{{ step }}</button>
      <button type="button" class="chip-btn mark" :aria-label="`Give ${buzz.name} ${step}`" @click="adjust(step)">+{{ step }}</button>
      <small v-if="buzz.next.length">Next in line: {{ buzz.next.join(", ") }}</small>
    </div>

    <div class="row">
      <div class="buttons">
        <button type="button" class="tbtn" aria-label="Previous song" title="Previous song (P)" :disabled="held || atStart" @click="emit('command', { type: 'previous' })">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 5 9 12l10 7z" /><path d="M5 5v14" /></svg>
        </button>
        <button
          type="button"
          class="tbtn"
          :aria-label="eventStep?.label ?? (state.playing ? 'Pause' : 'Play')"
          :title="`${eventStep?.label ?? (state.playing ? 'Pause' : 'Play')} (Space)`"
          :disabled="held && !eventStep"
          @click="goOn({ type: state.playing ? 'pause' : 'play' })"
        >
          <svg v-if="state.playing" class="solid" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
          <svg v-else class="solid" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 4 13 8-13 8z" /></svg>
        </button>
        <button type="button" class="main" :class="main && `main-${main.id}`" :disabled="!main" @click="pressMain">
          {{ main?.label ?? "Waiting for teams" }}<kbd v-if="main?.key">{{ main.key }}</kbd>
        </button>
        <button v-if="!isVideo" type="button" class="tbtn" aria-label="Skip to the last 3 seconds" title="Skip to the last 3 seconds (E)" :disabled="held || skipSeconds === null" @click="skipToEnd">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 5 8 7-8 7z" /><path d="m11 5 8 7-8 7z" /><path d="M21 5v14" /></svg>
        </button>
        <button
          type="button"
          class="tbtn"
          :aria-label="eventStep?.label ?? (atEnd ? 'End game' : 'Next song')"
          :title="eventStep ? `${eventStep.label} (N)` : atEnd ? 'End game and show the results (N)' : 'Next song (N)'"
          :disabled="(held && !eventStep) || (atEnd && state.summaryVisible)"
          @click="goOn({ type: 'next' })"
        >
          <svg v-if="atEnd" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V10" /><path d="M12 20V4" /><path d="M19 20v-7" /></svg>
          <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 10 7-10 7z" /><path d="M19 5v14" /></svg>
        </button>
        <button type="button" class="tbtn volume-toggle" aria-label="Song volume" :aria-expanded="volumeOpen" @click="volumeOpen = !volumeOpen">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M17 9a4 4 0 0 1 0 6" /></svg>
        </button>
      </div>

      <div class="timeline">
        <p class="where"><strong>{{ count }}</strong> <span>{{ status }}</span></p>
        <div class="progress">
          <button type="button" class="track" :disabled="held || !position?.duration" aria-label="Seek" @click="seekFromBar">
            <span class="track-fill" :style="{ width: `${progress * 100}%` }" />
            <span v-if="partBand" class="track-part" :style="partBand" />
          </button>
          <span class="time">{{ clockLabel(position?.currentTime) }} / {{ clockLabel(position?.duration) }}</span>
        </div>
      </div>

      <div v-if="isVideo" class="nudge" role="group" aria-label="Jump in the video">
        <button v-for="seconds in [-10, -5, 5, 10]" :key="seconds" type="button" class="chip-btn" :disabled="!position" @click="nudge(seconds)">{{ seconds > 0 ? "+" : "−" }}{{ Math.abs(seconds) }}s</button>
      </div>

      <label class="volume" :class="{ open: volumeOpen }">
        <span>Volume</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          aria-label="Song volume on the display"
          :value="state.songVolume"
          @input="setSongVolume(Number(($event.target as HTMLInputElement).value))"
        />
        <span class="volume-value">{{ Math.round(state.songVolume * 100) }}%</span>
      </label>
    </div>
  </section>
</template>

<style scoped>
.bar {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 -6px 18px rgba(0, 0, 0, 0.35);
}

.row {
  display: flex;
  align-items: center;
  gap: 18px;
}

.buttons {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}

.tbtn {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: var(--surface-raised);
  color: var(--text);
  cursor: pointer;
}

.tbtn:hover:not(:disabled) {
  border-color: var(--accent);
}

.tbtn svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.tbtn svg.solid {
  fill: currentColor;
}

/* One width whatever it says, so nothing beside it moves. */
.main {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 232px;
  height: 52px;
  border: none;
  border-radius: var(--radius-pill);
  background: var(--accent);
  color: var(--accent-ink);
  font-family: var(--font-sans);
  font-size: 17px;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}

.main kbd {
  padding: 1px 7px;
  border: 1px solid currentColor;
  border-radius: 5px;
  font: inherit;
  font-size: 12px;
  opacity: 0.75;
}

.main-wrong {
  background: var(--star);
}

.tbtn:disabled,
.main:disabled,
.chip-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.timeline {
  flex: 1;
  min-width: 0;
}

.where {
  display: flex;
  gap: 10px;
  margin: 0 0 5px;
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
}

.where span {
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
}

.progress {
  display: flex;
  align-items: center;
  gap: 12px;
}

.track {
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

.track:disabled {
  cursor: default;
}

.track-fill {
  position: absolute;
  inset: 0 auto 0 0;
  background: var(--accent);
}

/* The part that plays; the rest of the song dims around it. */
.track-part {
  position: absolute;
  inset-block: 0;
  border-inline: 2px solid var(--text);
  box-shadow: 0 0 0 100vmax rgba(0, 0, 0, 0.55);
}

.time {
  color: var(--muted);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}

.nudge {
  flex: none;
  display: flex;
  gap: 6px;
}

.volume {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
}

.volume input {
  width: 110px;
  accent-color: var(--accent);
}

.volume-value {
  min-width: 4.5ch;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.volume-toggle {
  display: none;
}

.strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  margin: 0;
  padding: 7px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  font-size: 14px;
}

.strip small {
  color: var(--muted);
  font-size: 13px;
}

.strip-bad {
  border-color: var(--fail);
}

.strip-star {
  border-color: var(--star);
}

.strip-buzz {
  border-color: var(--star);
  background: color-mix(in srgb, var(--star) 16%, var(--surface-sunken));
}

.buzz-name {
  font-family: var(--font-display);
  font-size: 19px;
}

.buzz-what {
  margin-right: 6px;
}

.chip-btn {
  min-height: 34px;
  padding: 4px 13px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: var(--surface-raised);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.chip-btn.mark:hover {
  border-color: var(--pass);
}

.chip-btn.mark.on {
  border-color: var(--pass);
  background: var(--pass);
  color: var(--accent-ink);
}

@media (max-width: 1100px) {
  .row {
    flex-wrap: wrap;
    gap: 8px 14px;
  }

  .timeline {
    order: -1;
    flex: 1 0 100%;
  }
}

@media (max-width: 700px) {
  .bar {
    padding: 8px 10px calc(8px + var(--safe-bottom, 0px));
    border-radius: var(--radius) var(--radius) 0 0;
  }

  .buttons {
    flex: 1;
    gap: 6px;
  }

  .tbtn {
    flex: none;
    width: 42px;
    height: 42px;
  }

  .main {
    flex: 1;
    width: auto;
    min-width: 0;
    height: 46px;
    padding: 0 8px;
    font-size: 15px;
  }

  .main kbd {
    display: none;
  }

  .volume-toggle {
    display: grid;
  }

  .volume:not(.open) {
    display: none;
  }

  .volume {
    flex: 1 0 100%;
  }

  .volume input {
    flex: 1;
  }

  /* Names and points stay on one line that scrolls, or a long list would push the buttons off a phone. */
  .strip-buzz {
    flex-wrap: nowrap;
    overflow-x: auto;
  }

  .strip-buzz > * {
    flex: none;
  }
}
</style>
