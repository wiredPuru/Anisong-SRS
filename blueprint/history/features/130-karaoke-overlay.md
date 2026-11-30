# Feature: Karaoke overlay on Listen

**From build-plan:** feature 130
**Status:** verified
**Branch:** `feature/130-karaoke-overlay`

## Goal

Let Listen show its lyrics on the picture, karaoke-style, instead of in the
band under it: the current line near the bottom of the frame with a colour fill
sweeping across it as it is sung, the next line dimmer beneath. It reuses
feature 129's timed lines and per-song offset; nothing new is fetched or stored
on the server.

## Design reference

No mockup; kara.moe's look is the reference in spirit (bottom-of-frame lines,
a left-to-right colour wipe, heavy outline), restyled with the app's tokens.
Layout, fixed so a build cannot drift:

```
+--------------------------------------------------+  .player-frame
|                                                  |
|                 video / cover / veil             |
|                                                  |
|      強くなれる理由を知った 僕を連れて進め         |  current, Japanese (sweeps)
|      tsuyoku nareru riyū o shitta boku o ...     |  current, romaji (sweeps)
|          泥だらけの走馬灯に酔う こわばる心    [Fix]|  next line, dim, small
|                                                  |  clearance for the
|  ( controls pill, shown on hover )               |  controls pill
+--------------------------------------------------+
```

- Swept part in `--star` (yellow; the Midnight theme's `--accent` is white, so
  it would not show against the white line - changed during the build), unswept part in white, both with a dark outline
  (`-webkit-text-stroke` plus a text-shadow halo) so they read on any picture.
- The overlay covers the frame exactly, like `StudyDetailsCard` does, using
  `usePlayerFrameBox`'s `--frame-*` variables. The overlay box ignores the
  pointer; only the lyric lines and the Fix chip take it (see Notes).
- The lines' bottom edge sits above the player's controls pill (`bottom: 12px`
  plus its height), so the controls are never covered when they appear.

## In scope

- **Setting:** an "On video" `menu-toggle` in Listen's Display menu, in the
  Lyrics sub-group (shown only while Lyrics is on), off by default, remembered
  in `localStorage` `gaqSrs:listenLyricsPlace` (`"band"` | `"video"`).
- **Overlay** (`ListenKaraokeOverlay.vue`): for `synced` lyrics, the current
  line (Japanese and romaji rows per the existing language switches) and the
  next non-gap line dimmer. Before the first line or on a gap line, the next
  line shows dim after a note mark, as in the band.
- **Sweep:** the fill across the current line runs from its start stamp to the
  next line's stamp (a gap line counts), capped at 8s; the last line sweeps
  over 5s. Offset applied as in 129b (`timeMs + offsetMs`). Pause holds the
  fill, seeking jumps it, random start opens mid-line correctly.
- **Fit:** each line stays on one row; a line wider than the frame is scaled
  down to fit (measured once per line change), never wrapped, since a wrapped
  line breaks the left-to-right wipe. Font size follows the frame width.
- **Band in overlay mode:**

  | State | With "On video" on |
  |---|---|
  | `synced` with lines | no band; lyrics on the picture |
  | `plain` | the full band's "Not timed" scroll box, unchanged |
  | loading | a small "Finding lyrics..." chip on the overlay, no band, so nothing jumps when lyrics arrive |
  | none, catalog, offline, unavailable, failed | the slim one-line band, with Retry or Fix as today |

- **Fix:** a small chip at the overlay's bottom right (same `fix` emit as the
  band), shown while the pointer is over the picture or the chip has focus,
  hidden under Hide Info.
- **Hide Info:** the overlay's lines blur and go inert, as the band's do;
  Reveal lifts it.
- **Flip cards:** hidden while Details or the Japanese breakdown is open.
- **Mix:** follows `currentCard`, timed by the slot showing it, as the band does.
- **Picture states:** shown over video, the cover record, and Kai's veils
  (Hide Video), so karaoke works on audio-only songs.
- The overlay's rAF loop runs only while it shows synced lines, and writes the
  sweep as a CSS variable on the element, never through reactive state per
  frame.

## Out of scope

- Per-syllable timing, kara.moe or Karaoke Mugen data, ASS subtitle parsing.
- Furigana over the overlay, translations, styling choices (font, colour,
  position) beyond what is fixed above.
- Overlay on Study, Preview, Party, or Listen's catalog requests (no lyrics
  there anyway).
- A hotkey for "On video" (can follow through the hotkey registry).
- Showing the band and the overlay at once.

## Build loop

Build one step at a time, never the whole feature at once.

1. Plan mode lays out the step before any code.
2. The AI implements just that step.
3. It shows the diff (not full files); you read it and understand it.
4. You approve, then choose whether to commit a checkpoint or roll straight on.
   Checkpoints are optional; `/complete` makes the real feature-level commit at the end.

Never accept a step you haven't read. If a diff is too big to review, the step was too big, so split it.

## Build steps

- [x] **Step 1 - Pure helpers** - in `app/utils/listenLyrics.ts`:
  `lyricSweepFraction(lines, index, timeMs, offsetMs)` (0..1 for the active
  line; next stamp or the 8s cap, 5s for the last line; 0 before the line
  starts, 1 after its window), `parseLyricsPlacement(raw)` (`"band"` by
  default, anything unknown is `"band"`), and `lyricsBandMode(state,
  placement)` returning `"full" | "slim" | "none"` per the table above (band
  placement keeps today's rule: slim only via `isSlimLyricsState`). With tests.
  *Done when:* `bun run test` passes with cases for mid-line, exact start, past
  the window, a following gap line ending the window, the 8s cap, the last
  line, a positive and a negative offset, an index of -1, bad stored values,
  and every row of the table for both placements.
- [x] **Step 2 - Setting and band modes** - the "On video" toggle and its
  storage in `useListenLyrics` (`placement` ref, `setPlacement`), and
  `ListenLyricsBand` taking a `mode` from `lyricsBandMode` (hidden, slim, or
  full). No overlay yet, so with On video on, synced lyrics are simply not
  shown. *Done when:* the toggle appears only while Lyrics is on and survives
  a reload; with it on, 紅蓮華's band disappears and the picture grows into the
  space; a mocked `none` reply shows the slim band and a mocked `plain` reply
  the full scroll box; turning it off brings the band back unchanged.
- [x] **Step 3 - Static overlay** - `ListenKaraokeOverlay.vue` placed over the
  frame in `.player-pane`, showing the current and next lines (no sweep yet),
  the loading chip, and the per-line scale-to-fit. *Done when:* the current
  line of 紅蓮華 shows over the video and changes with the song; `bun run
  measure /listen --size 1400x800 --select .karaoke-overlay,.player-frame`
  shows the overlay's box equal to the frame's; a long line (mocked reply)
  shrinks to fit on one row; "Finding lyrics..." shows on the overlay while a
  reply is pending, with no band.
- [x] **Step 4 - Sweep** - the overlay's rAF loop setting `--sweep` from
  `lyricSweepFraction`, the swept and unswept layers, and the outline.
  *Done when:* while 紅蓮華 plays the fill crosses each line and finishes about
  when the next line starts; pausing holds it and seeking jumps it; a 129c
  timing shift moves the sweep with the line; a Performance recording with the
  overlay hidden (Lyrics off, or Details open) shows no overlay rAF callbacks.
- [x] **Step 5 - Fix, Hide Info, flip cards, Mix, layout** - the Fix chip,
  Hide Info blur, hiding under Details and the Japanese breakdown, clearance
  above the controls pill, Mix, Hide Video, and narrow windows (820px).
  *Done when:* with the pointer over the picture the controls pill and the
  lines do not overlap (`bun run measure` with `--css` forcing the controls
  visible, or a hover screenshot); Fix opens 129c's modal and is absent under
  Hide Info; Hide Info blurs the lines until Reveal; D and J hide the overlay;
  with Mix on (short play length, 2s fade) the overlay switches to the
  incoming song at the handoff; Hide Video shows the lines over Kai's veil;
  at 800px wide the lines fit inside the frame; clicking the picture away from
  the lines still reaches the player.

## Files / areas

- `nuxt-app/app/utils/listenLyrics.ts` + `listenLyrics.test.ts`
- `nuxt-app/app/composables/useListenLyrics.ts` (placement state)
- `nuxt-app/app/components/listen/ListenKaraokeOverlay.vue` (new)
- `nuxt-app/app/components/listen/ListenLyricsBand.vue` (`mode` prop)
- `nuxt-app/app/pages/listen/index.vue` (menu toggle, overlay placement)

## Data / contracts

No server, schema, or route change. Reads 129's `LyricsReply` as is.

```ts
export type LyricsPlacement = "band" | "video";
export type LyricsBandMode = "full" | "slim" | "none";

export function lyricSweepFraction(lines: LyricsLine[], index: number, timeMs: number, offsetMs: number): number;
export function parseLyricsPlacement(raw: string | null): LyricsPlacement;
export function lyricsBandMode(state: LyricsBandState, placement: LyricsPlacement): LyricsBandMode;
```

`useListenLyrics` gains `placement: Ref<LyricsPlacement>` and
`setPlacement(next)`; `activeIndex`, `reply`, and the clock are reused as is.
`localStorage`: `gaqSrs:listenLyricsPlace`.

## Testing

Vitest is on. Step 1 holds all the new logic and ships its tests. Steps 2-5
are UI: playwright-cli screenshots of each state, `bun run measure` for the
overlay box and the controls clearance, a Performance recording for the rAF
check, plus `bun run test` and the build (to a scratch output dir, as 129
did, so a running party server's `.output` is untouched). If the overlay grows
non-trivial pure logic (for example the fit scale), move it into
`listenLyrics.ts` and test it there.

## Notes for the AI

- Client only. Nothing new calls `/api/lyrics`.
- The overlay is a sibling of `ListenMediaPlayer` inside `.player-pane`, sized
  by `--frame-*` like `StudyDetailsCard`; do not add anything to
  `StudyMediaPlayer.vue`, which is shared with Study and Preview.
- Pointer handling: the overlay box has `pointer-events: none` so clicks on
  the picture still reach the player; the lyric lines and the Fix chip set
  `pointer-events: auto`, so Migaku can attach to the Japanese line on hover.
  They sit above the controls pill, so they never block it.
- Keep the Japanese line real, selectable DOM text with `lang="ja"`. The swept
  copy layered over it is `aria-hidden` and `user-select: none`, so screen
  readers and Migaku see one line, not two.
- One rAF loop per job: the composable's loop keeps picking the active index;
  the overlay's loop only writes `--sweep`. Stop the overlay's loop when it is
  hidden, unmounted, or `document.hidden`.
- Write the sweep with `el.style.setProperty`, so Vue does not re-render each
  frame. Use `clip-path: inset(0 calc(100% - var(--sweep) * 100%) 0 0)` on the
  swept layer.
- No em dashes; comments only for the why.

## As built (2026-11-29)

- Steps 1-5 built and verified on `feature/130-karaoke-overlay`.
- **Deviation:** the sung part uses `--star` (yellow), not `--accent`; the
  Midnight theme's `--accent` is white, the same as the unswept line.
- The Fix chip sits level with the lines (76px off the frame's bottom), right
  edge, so it never covers the controls pill; the lines keep at least 64px of
  side padding to clear it.
- `ListenKaraokeOverlay` skips a sweep write when its own index from the clock
  disagrees with the page's `activeIndex` (one frame behind), and a `flush: "pre"`
  watch resets `--sweep` before a new line renders, so no line flashes full.
- Evidence: `bun run test` 222 files, 2989 tests; scratch-folder build passed;
  playwright-cli on 紅蓮華 (anime 533): overlay box equals the frame (1024x576),
  band hidden and frame 422 -> 576px tall, mocked none/plain replies slim/full,
  long line scaled to one row, loading chip, sweep advances/holds on pause/jumps
  on seek, +1.5s offset 0.54 -> 0.32 at the same moment, no overlay rAF with
  Details open, lines end 6px above the shown controls pill, Fix hidden off the
  picture and opens 129c's modal, Hide Info blurs and removes Fix, J hides the
  overlay, Hide Video shows lines over Kai, 800px window fits, Mix (artist 7,
  10s play length, 2s fade) switches with Now playing at each handoff.
- Known: Kai's "Listening..." bubble (Hide Video) and the "Paused" label can sit
  under the left end of the lines; romaji is about 13px at narrow widths.
