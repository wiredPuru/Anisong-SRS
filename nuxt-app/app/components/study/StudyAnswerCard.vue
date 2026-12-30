<script setup lang="ts">
import "~/assets/css/party-display-moe.css";
import "~/assets/css/party-display-themes.css";
import "~/assets/css/party-display-christmas.css";
import type { PartyAnswer } from "~/composables/usePartyDisplay";
import {
  answerCardLook,
  CARD_SIZE_MAX,
  CARD_SIZE_MIN,
  cardLayout,
  dragCardSize,
  otherTitles,
  parseCardSize,
  type AnswerCardTheme,
} from "~/utils/answerReveal";
import { revealFactLine } from "~/utils/partyRevealFacts";
import { partyThemeFontsUrl } from "~/utils/partyThemes";

// The answer as a wide strip over the playing clip. It carries party's reveal
// class names, so party's display themes style it.
const props = defineProps<{ answer: PartyAnswer; look: AnswerCardTheme }>();

const { id: appThemeId } = useAppTheme();
const { canUseRemote } = useNetworkMode();
const theme = computed(() => answerCardLook(props.look, appThemeId.value));
const fontsUrl = computed(() => (canUseRemote.value ? partyThemeFontsUrl(theme.value.fonts) : null));
useHead(() => ({ link: fontsUrl.value ? [{ rel: "stylesheet", href: fontsUrl.value }] : [] }));

const titles = computed(() => otherTitles(props.answer));
const factLine = computed(() => revealFactLine(props.answer.facts));
const title = computed(() => props.answer.animeTitleEnglish || props.answer.animeTitleRomaji);
const coverFailed = ref(false);
watch(() => props.answer.coverImageUrl, () => (coverFailed.value = false));

const STORAGE_KEY = "gaqSrs:answerCardSize";
// Kept clear above the card and below it, for the player's controls, in px.
const VERTICAL_ROOM = 104;

const root = ref<HTMLElement | null>(null);
const box = ref<HTMLElement | null>(null);
const size = ref(parseCardSize(localStorage.getItem(STORAGE_KEY)));
const cardHeight = ref(0);
const roomHeight = ref(0);
const layout = computed(() => cardLayout(size.value, cardHeight.value, roomHeight.value));

let observer: ResizeObserver | null = null;
function measure() {
  const frame = root.value?.offsetParent;
  if (!box.value || !frame) return;
  // offsetHeight ignores the scale, so measuring never feeds back into itself.
  cardHeight.value = box.value.offsetHeight;
  roomHeight.value = frame.clientHeight - VERTICAL_ROOM;
}
onMounted(() => {
  measure();
  observer = new ResizeObserver(measure);
  if (box.value) observer.observe(box.value);
  if (root.value?.offsetParent) observer.observe(root.value.offsetParent);
});
onBeforeUnmount(() => observer?.disconnect());

function save() {
  localStorage.setItem(STORAGE_KEY, String(size.value));
}

let drag: { pointerId: number; side: "left" | "right"; start: number; card: { width: number; height: number }; x: number; y: number } | null = null;

function begin(event: PointerEvent, side: "left" | "right") {
  const rect = box.value?.getBoundingClientRect();
  if (!rect || event.button !== 0) return;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  drag = { pointerId: event.pointerId, side, start: layout.value.scale, card: { width: rect.width, height: rect.height }, x: event.clientX, y: event.clientY };
}

function onMove(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.pointerId) return;
  const across = event.clientX - drag.x;
  size.value = dragCardSize(drag.start, drag.side === "right" ? across : -across, drag.y - event.clientY, drag.card);
}

function end(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.pointerId) return;
  drag = null;
  save();
}

function nudge(step: number) {
  size.value = Math.min(CARD_SIZE_MAX, Math.max(CARD_SIZE_MIN, layout.value.scale + step));
  save();
}

function reset() {
  size.value = 1;
  save();
}
</script>

<template>
  <!-- `display` plus the theme's class is what party's stylesheets are keyed on. -->
  <div ref="root" class="answer-card display" :class="theme.rootClass">
    <div ref="box" class="card-box" :style="{ width: `${layout.widthPercent}%`, '--card-scale': String(layout.scale) }">
      <section class="reveal" aria-label="Answer">
        <NetworkImage v-if="answer.coverImageUrl && !coverFailed" class="reveal-cover" :src="answer.coverImageUrl" alt="" @error="coverFailed = true" />
        <div class="strip-show">
          <div class="strip-head">
            <span class="kai-banner kai-banner-pass strip-slot">{{ formatThemeSlotLabel(answer.themeSlot) }}</span>
            <h2 class="reveal-title" :class="{ long: title.length > 34 }">{{ title }}</h2>
          </div>
          <p v-if="titles.romaji || titles.native" class="reveal-sub">
            <span v-if="titles.romaji">{{ titles.romaji }}</span>
            <span v-if="titles.native" lang="ja">{{ titles.native }}</span>
          </p>
          <p v-if="factLine || answer.facts.tags.length" class="strip-meta">
            <span v-if="factLine" class="reveal-facts">{{ factLine }}</span>
            <span v-for="tag in answer.facts.tags" :key="tag" class="reveal-tag">{{ tag }}</span>
          </p>
        </div>
        <div class="strip-song">
          <p class="reveal-song-title" :class="{ long: answer.songTitle.length > 28 }">{{ answer.songTitle }}</p>
          <p class="reveal-artist">{{ answer.artistName }}</p>
        </div>
      </section>
      <button
        v-for="side in (['left', 'right'] as const)"
        :key="side"
        type="button"
        class="card-handle"
        :class="side"
        aria-label="Resize the answer card. Arrow keys work too, double-click resets it."
        title="Drag to resize, double-click to reset"
        @pointerdown.stop.prevent="begin($event, side)"
        @pointermove="onMove"
        @pointerup="end"
        @pointercancel="end"
        @click.stop
        @dblclick.stop="reset"
        @keydown.up.stop.prevent="nudge(0.1)"
        @keydown.right.stop.prevent="nudge(0.1)"
        @keydown.down.stop.prevent="nudge(-0.1)"
        @keydown.left.stop.prevent="nudge(-0.1)"
      />
    </div>
  </div>
</template>

<!-- Unscoped: the mascot belongs to the player. Loading and error messages stay. -->
<style>
.player-frame:has(.answer-card) .player-kai:is(.mood-ready, .mood-paused, .mood-listening, .mood-guess) {
  visibility: hidden;
}
</style>

<style scoped>
.answer-card.display.display {
  position: absolute;
  left: 28px;
  right: 28px;
  bottom: 30px;
  z-index: 3;
  display: flex;
  justify-content: center;
  background: none;
  pointer-events: none;
  transition: bottom 0.15s ease;
}

/* Clear of the player's controls whenever they are up. */
.player-frame:not(.controls-rest) .answer-card.display.display,
.player-frame:hover .answer-card.display.display,
.player-frame:has(:focus-visible) .answer-card.display.display {
  bottom: 92px;
}

.card-box {
  position: relative;
  flex: none;
  /* Everything inside is in em, so the strip keeps its shape on any picture. */
  font-size: clamp(11px, 1.34cqw, 24px);
  pointer-events: auto;
  transform: scale(var(--card-scale));
  transform-origin: 50% 100%;
}

.reveal {
  display: flex;
  align-items: center;
  gap: 1.45em;
  padding: 1em 1.45em 0.9em;
  border: 2px solid var(--outline);
  border-radius: var(--radius);
  background: var(--glass-surface-panel);
  backdrop-filter: var(--glass-blur);
  box-shadow: var(--shadow-soft);
  animation: strip-in 320ms ease-out;
}

.reveal p,
.reveal h2 {
  margin: 0;
}

.reveal-cover {
  flex: none;
  height: 7.2em;
  aspect-ratio: 2 / 3;
  object-fit: cover;
  border: 2px solid var(--outline);
  border-radius: var(--radius-sm);
}

.strip-show,
.strip-song {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.35em;
  min-width: 0;
  overflow-wrap: anywhere;
}

.strip-show {
  flex: 2.2;
}

.strip-song {
  flex: 1;
  align-self: stretch;
  padding-left: 1.45em;
  border-left: 3px dashed color-mix(in srgb, var(--outline) 70%, transparent);
}

.strip-head {
  display: flex;
  align-items: center;
  gap: 1em;
}

.strip-slot {
  flex: none;
  font-size: 1.05em;
}

.reveal-title {
  color: var(--text);
  font-family: var(--font-display);
  font-size: 2.2em;
  line-height: 1.12;
}

.reveal-title.long {
  font-size: 1.45em;
}

.reveal-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.9em;
  color: var(--muted);
  line-height: 1.3;
}

.strip-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35em 0.55em;
  font-size: 0.95em;
}

.reveal-facts {
  color: var(--muted);
  font-weight: 700;
}

.reveal-tag {
  padding: 0.05em 0.7em;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  color: var(--muted);
}

.reveal-song-title {
  color: var(--accent);
  font-size: 1.7em;
  font-weight: 700;
  line-height: 1.2;
}

.reveal-song-title.long {
  font-size: 1.25em;
}

.reveal-artist {
  color: var(--text);
  font-size: 1.15em;
}

.card-handle {
  position: absolute;
  top: -14px;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 7px solid transparent;
  border-radius: 50%;
  background: var(--accent) padding-box;
  opacity: 0;
  transform: scale(calc(1 / var(--card-scale)));
  touch-action: none;
  transition: opacity 0.15s ease;
}

.card-handle.left {
  left: -14px;
  cursor: nwse-resize;
}

.card-handle.right {
  right: -14px;
  cursor: nesw-resize;
}

.card-box:hover .card-handle,
.card-handle:focus-visible {
  opacity: 1;
}

@media (hover: none) {
  .card-handle {
    opacity: 1;
  }
}

@keyframes strip-in {
  from {
    opacity: 0;
    transform: translateY(24px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .answer-card.display.display {
    transition: none;
  }

  .reveal {
    animation: none;
  }
}
</style>
