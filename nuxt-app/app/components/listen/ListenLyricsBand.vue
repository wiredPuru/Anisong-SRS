<script setup lang="ts">
import {
  canFixLyrics,
  canRetryLyrics,
  karaokeSweepFraction,
  lyricWindow,
  lyricsBandMessage,
  syllableDisplayText,
  syllableSpaceAfter,
  type LyricsBandMode,
  type LyricsBandState,
  type LyricsLanguages,
  type LyricsLine,
  type SyllableEdge,
} from "~/utils/listenLyrics";

const props = defineProps<{
  state: LyricsBandState;
  // "none" is the page's call (it leaves the band out); here it only reads slim or full.
  mode: Exclude<LyricsBandMode, "none">;
  activeIndex: number;
  languages: LyricsLanguages;
  // Hide Info: lyrics can give the song away, so they blur with the answer.
  hidden: boolean;
  // Seconds into the song on screen, or null while it has no clock.
  clock: () => number | null;
}>();
const emit = defineEmits<{ retry: []; fix: [] }>();

// The version list names the song, so it stays shut while the answer is hidden.
const showFix = computed(() => !props.hidden && canFixLyrics(props.state));

const message = computed(() => lyricsBandMessage(props.state));
const slim = computed(() => props.mode === "slim");
const lines = computed(() => (props.state.kind === "reply" ? props.state.reply.lines : []));
const view = computed(() => lyricWindow(lines.value, props.activeIndex));

const plain = computed(() => props.state.kind === "reply" && props.state.reply.status === "plain");

// The chosen language first, the other only when this line lacks it.
function rows(line: LyricsLine | null): { japanese: string | null; romaji: string | null } {
  if (!line) return { japanese: null, romaji: null };
  const japanese = props.languages.japanese ? line.japanese : null;
  const romaji = props.languages.romaji ? line.romaji : null;
  if (japanese || romaji) return { japanese, romaji };
  return { japanese: line.japanese, romaji: line.romaji };
}

function sideText(line: LyricsLine | null): string {
  const shown = rows(line);
  return shown.japanese ?? shown.romaji ?? "";
}

const current = computed(() => rows(view.value.current));

// Only kara.moe lines sweep here; LRCLIB lines in the band never had a fill.
const syllables = computed(() => {
  const list = view.value.current?.syllables;
  if (!list?.length || !current.value.romaji) return null;
  return list.map((syllable, index) => ({ text: syllableDisplayText(syllable), space: syllableSpaceAfter(list, index) }));
});

const bandRef = ref<HTMLElement | null>(null);
const romajiRef = ref<HTMLElement | null>(null);
let measured: { index: number; edges: SyllableEdge[] } = { index: -1, edges: [] };

function measure() {
  const edges = syllables.value ? measureSyllableEdges(romajiRef.value) : [];
  measured = { index: edges.length ? props.activeIndex : -1, edges };
}

watch(syllables, () => nextTick(measure), { immediate: true });

const sweepReply = computed(() =>
  props.state.kind === "reply" && props.state.reply.status === "synced" && props.state.reply.source === "karamoe"
    ? props.state.reply
    : null,
);

useLyricSweep({
  el: bandRef,
  clock: () => props.clock(),
  reply: sweepReply,
  activeIndex: () => props.activeIndex,
  fraction: (reply, index, timeMs) =>
    karaokeSweepFraction(reply.lines, index, timeMs, reply.offsetMs, measured.index === index ? measured.edges : []),
});

let observer: ResizeObserver | null = null;
onMounted(() => {
  if (typeof ResizeObserver === "undefined" || !bandRef.value) return;
  observer = new ResizeObserver(() => measure());
  observer.observe(bandRef.value);
});
onUnmounted(() => {
  observer?.disconnect();
});
</script>

<template>
  <section ref="bandRef" class="lyrics-band on-picture" :class="{ slim }" aria-label="Lyrics">
    <button
      v-if="showFix && !slim"
      type="button"
      class="lyrics-fix"
      title="Wrong lyrics or timing? Fix them"
      @click="emit('fix')"
    >
      Fix
    </button>
    <p v-if="message" class="lyrics-message">
      {{ message }}
      <button v-if="canRetryLyrics(state)" type="button" class="lyrics-retry" @click="emit('retry')">Retry</button>
      <button v-if="showFix && slim" type="button" class="lyrics-retry" title="Pick a version from LRCLIB" @click="emit('fix')">
        Fix
      </button>
    </p>
    <div v-else-if="plain" class="lyrics-plain" :class="{ blurred: hidden }" :inert="hidden">
      <p class="lyrics-plain-label">Not timed</p>
      <ol class="lyrics-plain-lines">
        <li v-for="(line, index) in lines" :key="index" :class="{ gap: !line.japanese && !line.romaji }">
          <span v-if="rows(line).japanese" class="lyrics-plain-ja" lang="ja">{{ rows(line).japanese }}</span>
          <span v-if="rows(line).romaji" class="lyrics-plain-romaji">{{ rows(line).romaji }}</span>
        </li>
      </ol>
    </div>
    <div v-else class="lyrics-sync" :class="{ blurred: hidden }" :inert="hidden">
      <p class="lyrics-side" :lang="rows(view.previous).japanese ? 'ja' : undefined">{{ sideText(view.previous) }}</p>
      <template v-if="view.current">
        <p v-if="current.japanese" class="lyrics-ja" lang="ja">{{ current.japanese }}</p>
        <p v-if="current.romaji" :class="current.japanese ? 'lyrics-romaji' : 'lyrics-romaji-main'">
          <span v-if="syllables" ref="romajiRef" class="lyrics-sweep-line"
            ><template v-for="(syllable, index) in syllables" :key="index"><span class="karaoke-syl">{{ syllable.text }}</span>{{ syllable.space ? " " : "" }}</template
            ><span class="lyrics-fill" aria-hidden="true">{{ current.romaji }}</span></span
          ><template v-else>{{ current.romaji }}</template>
        </p>
      </template>
      <p v-else class="lyrics-waiting" aria-hidden="true">&#9834;</p>
      <p class="lyrics-side" :lang="rows(view.upcoming).japanese ? 'ja' : undefined">{{ sideText(view.upcoming) }}</p>
    </div>
  </section>
</template>

<style scoped>
.lyrics-band {
  position: relative;
  flex: none;
  align-self: center;
  width: max(min(100%, 820px), var(--frame-w, 100%));
  max-width: 100%;
  height: 8.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px 18px;
  border-radius: 22px;
  border: 1px solid var(--border);
  background: var(--surface);
  overflow: hidden;
  text-align: center;
}

.lyrics-band.slim {
  height: auto;
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  font-size: 0.85rem;
}

.lyrics-band.slim .lyrics-retry {
  padding: 1px 10px;
  font-size: 0.75rem;
}

.lyrics-fix {
  position: absolute;
  top: 8px;
  right: 10px;
  padding: 2px 10px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: var(--surface-raised);
  color: var(--muted);
  font: inherit;
  font-size: 0.75rem;
  cursor: pointer;
  opacity: 0.7;
}

.lyrics-band:hover .lyrics-fix,
.lyrics-fix:focus-visible {
  opacity: 1;
}

.lyrics-fix:hover {
  border-color: var(--accent);
  color: var(--text);
}

.lyrics-message {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--muted);
}

.lyrics-retry {
  padding: 4px 14px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text);
  font: inherit;
  cursor: pointer;
}

.lyrics-retry:hover {
  border-color: var(--accent);
}

/* Fixed rows so a long or missing line never moves the others. */
.lyrics-sync {
  width: 100%;
  display: grid;
  grid-template-rows: 1.3em auto auto 1.3em;
  align-content: center;
  gap: 2px;
}

.lyrics-sync p {
  margin: 0;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.lyrics-side {
  font-size: 0.85rem;
  color: var(--faint);
}

.lyrics-ja {
  font-family: var(--font-display);
  font-size: 1.45rem;
  line-height: 1.35;
  color: var(--text);
}

.lyrics-romaji {
  font-size: 0.95rem;
  color: var(--accent);
}

.lyrics-romaji-main {
  font-size: 1.3rem;
  line-height: 1.35;
  color: var(--text);
}

/* The offset parent the syllable spans are measured against. */
.lyrics-sweep-line {
  position: relative;
  display: inline-block;
  white-space: nowrap;
}

/* The sung part: a --star copy over the line, cut back to --sweep. */
.lyrics-fill {
  position: absolute;
  inset: 0;
  color: var(--star);
  user-select: none;
  pointer-events: none;
  clip-path: inset(0 calc(100% - var(--sweep, 0) * 100%) 0 0);
}

.blurred {
  filter: blur(9px);
  user-select: none;
}

.lyrics-plain {
  width: 100%;
  height: 100%;
  overflow-y: auto;
  text-align: center;
}

.lyrics-plain.blurred {
  overflow: hidden;
}

.lyrics-plain-label {
  margin: 0 0 4px;
  font-size: 0.75rem;
  color: var(--faint);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.lyrics-plain-lines {
  margin: 0;
  padding: 0;
  list-style: none;
}

.lyrics-plain-lines li {
  display: flex;
  flex-direction: column;
  padding: 3px 0;
}

.lyrics-plain-lines li.gap {
  height: 0.8em;
}

.lyrics-plain-ja {
  font-size: 1rem;
}

.lyrics-plain-romaji {
  font-size: 0.85rem;
  color: var(--accent);
}

@media (max-width: 820px) {
  .lyrics-band:not(.slim) {
    height: 7rem;
    padding: 8px 12px;
    border-radius: 16px;
  }

  .lyrics-ja,
  .lyrics-waiting {
    font-size: 1.15rem;
  }

  .lyrics-romaji-main {
    font-size: 1.05rem;
  }

  .lyrics-romaji {
    font-size: 0.85rem;
  }

  .lyrics-side {
    font-size: 0.78rem;
  }
}

.lyrics-waiting {
  font-size: 1.45rem;
  line-height: 1.35;
  color: var(--muted);
}
</style>
