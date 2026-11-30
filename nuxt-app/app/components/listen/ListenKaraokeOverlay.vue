<script setup lang="ts">
import {
  activeLyricIndex,
  canFixLyrics,
  lyricSweepFraction,
  lyricWindow,
  type LyricsBandState,
  type LyricsLanguages,
  type LyricsLine,
} from "~/utils/listenLyrics";

const props = defineProps<{
  // Only loading or synced lines reach here; every other state stays in the band.
  state: LyricsBandState;
  activeIndex: number;
  languages: LyricsLanguages;
  hidden: boolean;
  // Seconds into the song on screen, or null while it has no clock.
  clock: () => number | null;
}>();
const emit = defineEmits<{ fix: [] }>();

// The version list names the song, so it stays shut while the answer is hidden.
const showFix = computed(() => !props.hidden && canFixLyrics(props.state));

const lines = computed(() => (props.state.kind === "reply" ? props.state.reply.lines : []));
const view = computed(() => lyricWindow(lines.value, props.activeIndex));

// The chosen language first, the other only when this line lacks it.
function rows(line: LyricsLine | null): { japanese: string | null; romaji: string | null } {
  if (!line) return { japanese: null, romaji: null };
  const japanese = props.languages.japanese ? line.japanese : null;
  const romaji = props.languages.romaji ? line.romaji : null;
  if (japanese || romaji) return { japanese, romaji };
  return { japanese: line.japanese, romaji: line.romaji };
}

const current = computed(() => rows(view.value.current));
const upcoming = computed(() => {
  const shown = rows(view.value.upcoming);
  return { text: shown.japanese ?? shown.romaji ?? "", japanese: shown.japanese !== null };
});

const overlayRef = ref<HTMLElement | null>(null);
const jaRef = ref<HTMLElement | null>(null);
const romajiRef = ref<HTMLElement | null>(null);
const nextRef = ref<HTMLElement | null>(null);
const fit = reactive({ ja: 1, romaji: 1, next: 1 });

// A wrapped line would break the left-to-right wipe, so a long one shrinks to
// one row instead. offsetWidth ignores the transform, so this never feeds back.
function scaleFor(el: HTMLElement | null, room: number): number {
  if (!el || room <= 0) return 1;
  const natural = el.offsetWidth;
  return natural > room ? room / natural : 1;
}

function measure() {
  const room = overlayRef.value?.querySelector<HTMLElement>(".karaoke-lines")?.clientWidth ?? 0;
  fit.ja = scaleFor(jaRef.value, room);
  fit.romaji = scaleFor(romajiRef.value, room);
  fit.next = scaleFor(nextRef.value, room);
}

watch([current, upcoming], () => nextTick(measure), { immediate: true });

const reply = computed(() => (props.state.kind === "reply" && props.state.reply.status === "synced" ? props.state.reply : null));

// Written straight to the element so the fill moves every frame without a re-render.
function writeSweep(): boolean {
  const el = overlayRef.value;
  const current = reply.value;
  const seconds = props.clock();
  if (!el || !current || seconds === null) return false;
  const timeMs = seconds * 1000;
  // The page's index lags a frame behind the clock; writing the old line's
  // fraction then would flash a full fill on the incoming line.
  if (activeLyricIndex(current.lines, timeMs, current.offsetMs) !== props.activeIndex) return false;
  const fraction = lyricSweepFraction(current.lines, props.activeIndex, timeMs, current.offsetMs);
  el.style.setProperty("--sweep", fraction.toFixed(4));
  return true;
}

// Runs before the new line renders, so it never shows the last line's fill.
watch(
  () => props.activeIndex,
  () => {
    if (!writeSweep()) overlayRef.value?.style.setProperty("--sweep", "0");
  },
  { flush: "pre" },
);

let frame: number | null = null;
function tick() {
  frame = null;
  writeSweep();
  frame = requestAnimationFrame(tick);
}
function stopTicking() {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
}
function syncTicking() {
  const run = reply.value !== null && !document.hidden;
  if (run && frame === null) frame = requestAnimationFrame(tick);
  if (!run) stopTicking();
}
watch(reply, syncTicking);

let observer: ResizeObserver | null = null;
onMounted(() => {
  syncTicking();
  document.addEventListener("visibilitychange", syncTicking);
  if (typeof ResizeObserver === "undefined" || !overlayRef.value) return;
  observer = new ResizeObserver(() => measure());
  observer.observe(overlayRef.value);
});
onUnmounted(() => {
  stopTicking();
  document.removeEventListener("visibilitychange", syncTicking);
  observer?.disconnect();
});
</script>

<template>
  <div ref="overlayRef" class="karaoke-overlay">
    <p v-if="state.kind === 'loading'" class="karaoke-chip">Finding lyrics...</p>
    <div v-else class="karaoke-lines" :class="{ blurred: hidden }" :inert="hidden" aria-label="Lyrics">
      <template v-if="view.current">
        <p v-if="current.japanese" class="karaoke-row">
          <span ref="jaRef" class="karaoke-line karaoke-ja" lang="ja" :style="{ '--fit': fit.ja }"
            >{{ current.japanese }}<span class="karaoke-fill" aria-hidden="true">{{ current.japanese }}</span></span
          >
        </p>
        <p v-if="current.romaji" class="karaoke-row">
          <span
            ref="romajiRef"
            class="karaoke-line"
            :class="current.japanese ? 'karaoke-romaji' : 'karaoke-romaji-main'"
            :style="{ '--fit': fit.romaji }"
          >{{ current.romaji }}<span class="karaoke-fill" aria-hidden="true">{{ current.romaji }}</span></span
          >
        </p>
      </template>
      <p v-if="upcoming.text" class="karaoke-row">
        <span
          ref="nextRef"
          class="karaoke-line karaoke-next"
          :lang="upcoming.japanese ? 'ja' : undefined"
          :style="{ '--fit': fit.next }"
        ><span v-if="!view.current" class="karaoke-note" aria-hidden="true">&#9834; </span>{{ upcoming.text }}</span>
      </p>
    </div>
    <button v-if="showFix" type="button" class="karaoke-fix" title="Wrong lyrics or timing? Fix them" @click="emit('fix')">
      Fix
    </button>
  </div>
</template>

<style scoped>
/* Covers the frame exactly, like StudyDetailsCard; the page sets --frame-*. */
.karaoke-overlay {
  position: absolute;
  top: var(--frame-top, 0);
  left: var(--frame-left, 0);
  width: var(--frame-w, 100%);
  height: var(--frame-h, 100%);
  z-index: 6;
  container-type: inline-size;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  /* Clears the player's controls pill (12px off the bottom, 56px tall). */
  padding: 0 max(4%, 64px) 76px;
  border-radius: 22px;
  overflow: hidden;
}

.karaoke-lines {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2em;
  font-size: clamp(18px, 3.4cqw, 56px);
}

.karaoke-row {
  margin: 0;
  width: 100%;
  display: flex;
  justify-content: center;
}

.karaoke-line {
  position: relative;
  display: inline-block;
  white-space: nowrap;
  transform: scale(var(--fit, 1));
  transform-origin: center bottom;
  pointer-events: auto;
  color: var(--text-on-scrim);
  -webkit-text-stroke: 0.12em var(--accent-ink);
  paint-order: stroke fill;
  text-shadow: var(--text-shadow-overlay);
  line-height: 1.3;
}

/* The sung part: a coloured copy over the line, cut back to --sweep. --star,
   not --accent: the Midnight theme's accent is white, the same as the line. */
.karaoke-fill {
  position: absolute;
  inset: 0;
  color: var(--star);
  text-shadow: none;
  user-select: none;
  pointer-events: none;
  clip-path: inset(0 calc(100% - var(--sweep, 0) * 100%) 0 0);
}

.karaoke-ja {
  font-family: var(--font-display);
  font-size: 1em;
}

.karaoke-romaji {
  font-size: 0.55em;
  -webkit-text-stroke-width: 0.16em;
}

.karaoke-romaji-main {
  font-size: 0.9em;
}

.karaoke-next {
  font-size: 0.58em;
  opacity: 0.72;
  -webkit-text-stroke-width: 0.16em;
}

/* Level with the lines, so it never sits on the controls pill. Shown while the
   pointer is over the picture (the overlay itself ignores the pointer). */
.karaoke-fix {
  position: absolute;
  right: 14px;
  bottom: 76px;
  padding: 2px 10px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--muted);
  font: inherit;
  font-size: 0.75rem;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.15s ease;
}

:global(.player-pane:hover .karaoke-fix),
.karaoke-fix:focus-visible {
  opacity: 1;
  pointer-events: auto;
}

.karaoke-fix:hover {
  border-color: var(--accent);
  color: var(--text);
}

@media (hover: none) {
  .karaoke-fix {
    opacity: 1;
    pointer-events: auto;
  }
}

@media (prefers-reduced-motion: reduce) {
  .karaoke-fix {
    transition: none;
  }
}

.karaoke-chip {
  margin: 0;
  padding: 4px 14px;
  border-radius: var(--radius-pill);
  background: var(--scrim);
  color: var(--text-on-scrim);
  font-size: 0.85rem;
}

.blurred {
  filter: blur(9px);
  user-select: none;
}
</style>
