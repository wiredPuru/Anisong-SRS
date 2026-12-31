<script setup lang="ts">
import type { PartyAnswer } from "~/composables/usePartyDisplay";

const { hint } = useHotkeys();
const props = defineProps<{
  themeSlot: string;
  animeTitleEnglish: string;
  animeTitleNative: string;
  songTitle: string;
  artistName: string;
  coverImageUrl: string | null;
  // Placeholders only while hidden, so no answer is in the DOM for a screen
  // reader or Migaku to read out early.
  hidden: boolean;
  hiddenLine?: string;
  // Named even while the rest is hidden, when a round asks for an OP/ED number
  // but not the show, which that number means nothing without.
  knownAnime?: string | null;
  revealable?: boolean;
  // Seconds until Auto Reveal shows the answer; null when no countdown runs.
  countdownSeconds?: number | null;
  // The card is flipped to its details, which already show the info, so the
  // bar offers the way back to the video instead.
  onDetails?: boolean;
  // The answer card is out. Over the picture ("picture") the bar steps back to
  // the result; on a phone ("bar") the bar carries the card itself.
  answerCard?: { place: "picture" | "bar"; answer: PartyAnswer } | null;
  // A graded round puts a check or cross on the cover until the next card.
  result?: "pass" | "fail" | null;
}>();

const emit = defineEmits<{ reveal: []; watchVideo: []; openDetails: [] }>();

const coverFailed = ref(false);
watch(() => props.coverImageUrl, () => (coverFailed.value = false));

const native = computed(() =>
  props.animeTitleNative && props.animeTitleNative !== props.animeTitleEnglish ? props.animeTitleNative : null,
);
</script>

<template>
  <section class="now-playing" :aria-label="hidden ? 'Now playing, answer hidden' : 'Now playing'">
    <StudyAnswerPanel v-if="answerCard?.place === 'bar'" class="np-answer" :answer="answerCard.answer" :result="result" @details="emit('openDetails')" />
    <div v-if="answerCard?.place !== 'bar'" class="np-art-wrap">
      <div v-if="onDetails" class="np-art" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M5 4l14 8-14 8z" /></svg>
      </div>
      <div v-else class="np-art" :class="{ revealed: !hidden && coverImageUrl && !coverFailed }" aria-hidden="true">
        <NetworkImage v-if="!hidden && coverImageUrl && !coverFailed" :src="coverImageUrl" alt="" @error="coverFailed = true" />
        <span v-else-if="hidden">?</span>
        <svg v-else viewBox="0 0 24 24"><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></svg>
      </div>
      <span v-if="result" :key="result" class="np-badge" :class="result" aria-hidden="true">
        <svg v-if="result === 'pass'" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
        <svg v-else viewBox="0 0 24 24"><path d="M6 6l12 12" /><path d="M18 6 6 18" /></svg>
      </span>
    </div>
    <div v-if="answerCard?.place !== 'bar'" class="np-text">
      <template v-if="onDetails">
        <p class="np-title">Keep watching?</p>
        <p class="np-sub">The clip is still playing behind the details.</p>
        <button type="button" class="np-watch" @click="emit('watchVideo')">
          Back to the video <kbd v-if="hint('flipCard')">{{ hint("flipCard") }}</kbd>
        </button>
      </template>
      <template v-else-if="answerCard">
        <p class="np-title">{{ result === "pass" ? "Got it" : result === "fail" ? "Missed" : "Did you get it?" }}</p>
        <button type="button" class="np-watch" @click="emit('openDetails')">
          All details <kbd v-if="hint('flipCard')">{{ hint("flipCard") }}</kbd>
        </button>
      </template>
      <template v-else-if="hidden">
        <p class="np-title">{{ knownAnime ?? "Now playing" }}</p>
        <p v-if="countdownSeconds != null" class="np-sub np-countdown">
          Revealing in <strong>{{ countdownSeconds }}</strong>
        </p>
        <p v-else class="np-sub">{{ hiddenLine ?? "Answer hidden" }}</p>
        <button
          v-if="revealable"
          type="button"
          class="np-reveal"
          aria-label="Reveal song information"
          @click="emit('reveal')"
          @keydown.enter.stop
          @keydown.space.stop
        />
      </template>
      <template v-else>
        <p class="np-title">{{ animeTitleEnglish }}</p>
        <p v-if="native" class="np-native" lang="ja">{{ native }}</p>
        <p class="np-sub">{{ songTitle }} &middot; {{ artistName }} &middot; {{ formatThemeSlotLabel(themeSlot) }}</p>
      </template>
    </div>
    <div class="np-main">
      <slot />
    </div>
  </section>
</template>

<style scoped>
/* The music-player bar under the video: what is playing on the left, the
   round's one control on the right. Answers live here rather than over the
   picture so the clip is never covered while it plays. */
.now-playing {
  position: relative;
  display: grid;
  grid-template-columns: auto minmax(11rem, 22rem) minmax(0, 1fr);
  align-items: center;
  gap: 18px;
  min-height: 92px;
  padding: 12px 14px 12px 12px;
  border-radius: 22px;
  border: 1px solid var(--border);
  background: var(--glass-surface-panel);
  box-shadow: 0 18px 40px rgba(var(--shade-rgb), 0.45);
  color: var(--text);
}

.bar-reveal .np-text {
  isolation: isolate;
}

.bar-reveal .np-text::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: -7px -8px;
  border-radius: 10px;
  border-inline-start: 5px solid var(--accent);
  background: linear-gradient(100deg, color-mix(in srgb, var(--accent) 30%, transparent), var(--accent-glow));
  pointer-events: none;
}

.bar-reveal::after {
  content: "";
  position: absolute;
  inset: -1px;
  border-radius: inherit;
  pointer-events: none;
  box-shadow: inset 0 0 0 2px var(--accent), inset 0 0 28px var(--accent-glow), var(--shadow-accent);
}

.bar-reveal::after,
.bar-reveal .np-text::before {
  opacity: 0;
  animation: answer-glow 1600ms ease-in-out;
}

@keyframes answer-glow {
  0%, 45% { opacity: 1; }
}

@media (prefers-reduced-motion: no-preference) {
  .bar-reveal .np-text {
    animation: answer-rise 440ms cubic-bezier(0.2, 0.9, 0.3, 1.3);
  }

  @keyframes answer-rise {
    from { transform: translateY(12px); }
  }
}

@media (prefers-reduced-motion: reduce) {
  .bar-reveal::after,
  .bar-reveal .np-text::before {
    animation-timing-function: step-end;
  }
}

.np-art {
  display: grid;
  place-items: center;
  width: 68px;
  height: 68px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: rgba(var(--lift-rgb), 0.06);
  color: var(--muted);
  font: 700 28px var(--font-display);
  overflow: hidden;
}

.np-art-wrap {
  position: relative;
}

/* Marks the round's result and stays until the next card; it pops in with the
   grade moment so the two read as one beat. */
.np-badge {
  position: absolute;
  right: -7px;
  bottom: -7px;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 2px solid var(--surface);
  border-radius: 50%;
  animation: badge-pop 420ms cubic-bezier(0.2, 1.4, 0.4, 1) 120ms backwards;
}

.np-badge.pass {
  background: var(--pass);
  color: var(--pass-ink);
}

.np-badge.fail {
  background: var(--fail);
  color: var(--fail-ink);
}

.np-badge svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

@keyframes badge-pop {
  0% { opacity: 0; transform: scale(0); }
  60% { opacity: 1; transform: scale(1.3); }
  100% { opacity: 1; transform: scale(1); }
}

@media (prefers-reduced-motion: reduce) {
  .np-badge {
    animation: none;
  }
}

.np-art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.np-art svg {
  width: 26px;
  height: 26px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.np-text {
  position: relative;
  min-width: 0;
}

.np-text p {
  margin: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.np-title {
  font: 700 19px var(--font-display);
  letter-spacing: -0.01em;
}

.np-native {
  margin-top: 2px;
  color: var(--muted);
  font-size: 14px;
}

.np-sub {
  margin-top: 4px;
  color: var(--muted);
  font-size: 14px;
}

.np-countdown {
  color: var(--accent);
  font-weight: 700;
}

.np-countdown strong {
  font-variant-numeric: tabular-nums;
}

.np-watch {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  padding: 5px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-pill);
  background: rgba(var(--lift-rgb), 0.06);
  color: var(--text);
  font: 700 13px var(--font-sans);
  cursor: pointer;
}

.np-watch:hover {
  background: rgba(var(--lift-rgb), 0.12);
}

.np-watch kbd {
  padding: 0 5px;
  border-radius: 5px;
  border: 1px solid currentColor;
  font: 700 11px var(--font-sans);
  opacity: 0.6;
}

.np-reveal {
  position: absolute;
  inset: -6px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  cursor: pointer;
}

.np-reveal:hover {
  background: rgba(var(--lift-rgb), 0.05);
}

.np-answer {
  grid-column: 1 / -1;
}

.np-main {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
}

@media (max-width: 900px) {
  .now-playing {
    grid-template-columns: auto minmax(0, 1fr);
  }

  .np-main {
    grid-column: 1 / -1;
  }
}

@media (max-width: 640px) {
  .now-playing {
    gap: 12px 14px;
    min-height: 0;
    padding: 12px;
    border-radius: 20px;
  }

  .np-art {
    width: 56px;
    height: 56px;
    border-radius: 12px;
    font-size: 24px;
  }

  .np-title {
    font-size: 17px;
  }

  .np-sub {
    font-size: 13px;
  }
}
</style>
