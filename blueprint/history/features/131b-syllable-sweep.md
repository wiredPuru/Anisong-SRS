# Feature: Syllable sweep

**From build-plan:** feature 131b (parent 131, kara.moe karaoke lyrics)
**Status:** verified
**Branch:** `feature/131b-syllable-sweep`

## Goal

Lines that come from kara.moe (131a) carry per-syllable timing. Use it: on
Listen, the yellow fill on the current line moves syllable by syllable, in time
with the singing, both on the picture (130's overlay) and in the band (129b).
LRCLIB lines are unchanged: the overlay keeps 130's line sweep, and the band
keeps no sweep.

## In scope

- **Sweep maths** (pure, `app/utils/listenLyrics.ts`):
  - `syllableSweepFraction(syllables, edges, timeMs, offsetMs)`: how far across
    the line the fill reaches. Before the first syllable starts, 0. Inside
    syllable `i`, `edges[i].start` plus that syllable's own progress across
    `edges[i]`. Between syllables (one ended, the next not started), the end of
    the last one sung. After the last syllable ends, 1. Times shift by
    `offsetMs` exactly as `timeMs + offsetMs` does for lines. A zero-length
    syllable counts as sung once reached.
  - `characterEdges(syllables)`: edges by character count, used until the DOM
    has been measured, so the first frame of a line is never blank or full.
  - `SyllableEdge { start: number; end: number }`, fractions of the line's
    width (0-1).
- **Shared sweep loop**: the overlay's rAF loop, frame-lag guard, visibility
  handling and `--sweep` write move into `app/composables/useLyricSweep.ts`,
  which takes the element, the clock, the reply, the active index and a
  fraction function. The overlay uses it with today's line fraction, unchanged.
- **Overlay** (`ListenKaraokeOverlay.vue`): when the current line has
  syllables, the romaji row renders one `<span>` per syllable (trailing space
  kept outside the span, so the space is jumped, not swept), `measure()` reads
  each span's `offsetLeft`/`offsetWidth` against the line's `offsetWidth` into
  edges, and the fill uses `syllableSweepFraction`. The fill copy and the
  one-row `--fit` scaling are unchanged.
- **Band** (`ListenLyricsBand.vue`): the current romaji line of a kara.moe line
  gets the same fill copy and syllable sweep, in the band's own colours
  (`--star` on the band's surface, no stroke). The band gains a `clock` prop
  from the page, as the overlay has. LRCLIB lines in the band get no fill.
- The loop runs only while a synced reply is showing and the tab is visible,
  as today; under Hide Info the lines stay blurred and inert and still sweep.

## Out of scope

- Fix listing kara.moe versions (131c).
- Japanese text or furigana for kara.moe lines; duet / multi-voice colours.
- Sweeping the next or previous lines, or any per-syllable animation beyond
  the fill (no bounce, no scale).
- Changing how lines activate (`activeLyricIndex`) or the gap lines from 131a.

## Build loop

Build one step at a time, never the whole feature at once.

1. Plan mode lays out the step before any code.
2. The AI implements just that step.
3. It shows the diff (not full files); you read it and understand it.
4. You approve, then choose whether to commit a checkpoint or roll straight on.
   Checkpoints are optional; `/complete` makes the real feature-level commit at the end.

Never accept a step you haven't read. If a diff is too big to review, the step was too big, so split it.

## Build steps

- [x] **Step 1 - Sweep maths** - `SyllableEdge`, `syllableSweepFraction`,
  `characterEdges` in `app/utils/listenLyrics.ts`. *Done when:* `bun run test`
  passes with cases for: before the first syllable (0); midway through a
  syllable; exactly at a syllable's start; between two syllables (holds the
  end of the earlier one); after the last (1); a positive and a negative
  offset; a zero-length syllable; an empty syllable list (0); edges shorter
  than the syllable list (falls back to `characterEdges`); character edges
  for `["tsu","yo","ku"]` giving widths 3/7, 2/7, 2/7 and ending at 1, and
  for `["ku ","na"]` counting the space between them (`ku` 0-2/5, `na`
  3/5-1).
- [x] **Step 2 - Shared sweep loop** - `useLyricSweep` composable taking
  `{ el, clock, reply, activeIndex, fraction }`, with the overlay switched to
  it and passing `lyricSweepFraction`. No behaviour change. *Done when:* the
  overlay on an LRCLIB song still sweeps line by line (screenshot mid-line),
  no console errors, and the old loop code is gone from the overlay.
- [x] **Step 3 - Syllable sweep on the overlay** - syllable spans in the
  romaji row, measured edges (re-measured on line change and resize), and the
  composable given a fraction function that uses `syllableSweepFraction` for
  a line with syllables and `lyricSweepFraction` otherwise. *Done when:* on
  紅蓮華 (`/listen?type=anime&id=533`, On video) seeked to 2.4s, `--sweep` on
  the overlay equals the measured fraction inside "ku" (checked with `eval`
  against the spans' boxes) and a screenshot shows "tsuyo" filled and "ku"
  part filled; at 1.0s the line before it is unfilled; an LRCLIB song still
  line-sweeps; resizing the window keeps the fill aligned to the letters.
- [x] **Step 4 - Syllable sweep in the band** - fill copy on the band's
  current romaji line for kara.moe lines, `clock` prop wired from
  `pages/listen/index.vue`, using `useLyricSweep`. *Done when:* 紅蓮華 with
  Lyrics in the band shows the same partial fill at 2.4s (screenshot and
  `eval`), an LRCLIB song's band line has no fill element, Hide Info blurs the
  band as before, and no console errors.

## Files / areas

- `nuxt-app/app/utils/listenLyrics.ts` + `listenLyrics.test.ts`
- `nuxt-app/app/composables/useLyricSweep.ts` (new)
- `nuxt-app/app/components/listen/ListenKaraokeOverlay.vue`
- `nuxt-app/app/components/listen/ListenLyricsBand.vue`
- `nuxt-app/app/pages/listen/index.vue` (one `:clock` prop)

## Data / contracts

Client only; no server, schema or route change. Reads 131a's
`LyricsLine.syllables` (`{ text, startMs, durationMs }[] | null`, song time
before the offset).

```ts
export interface SyllableEdge {
  start: number; // 0-1, fraction of the line's width
  end: number;
}

export function syllableSweepFraction(
  syllables: LyricSyllable[],
  edges: SyllableEdge[],
  timeMs: number,
  offsetMs: number,
): number;

export function characterEdges(syllables: LyricSyllable[]): SyllableEdge[];
```

`characterEdges` counts each syllable's trimmed text, with one space between
syllables whose text ended in whitespace, matching how the spans render.

## Testing

Vitest is on. Step 1 ships tests for both pure functions. Steps 2-4 are UI:
evidence is `bun run measure`/playwright `eval` of `--sweep` against measured
syllable boxes at a known seek time, screenshots of overlay and band on
紅蓮華 and on an LRCLIB song (song 80, "irony"), console checks, plus
`bun run test` and `bun run build`.

## Notes for the AI

- Client only. `--sweep` is written to the element every frame, never through
  Vue state, as 130 does.
- `offsetLeft`/`offsetWidth` ignore the `--fit` transform, so measuring never
  feeds back into scaling; keep the line `position: relative` so it is the
  spans' offset parent.
- The base text and the fill copy must lay out identically: syllable spans
  carry no styling of their own.
- Keep the frame-lag guard from 130 (do not write the old line's fraction to
  the new line).
- No em dashes; comments only for the why.
