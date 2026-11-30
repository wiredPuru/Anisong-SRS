# Feature: Karaoke panel on Listen

**From build-plan:** feature 129b (parent 129, Listen lyrics)
**Status:** verified
**Branch:** `feature/129b-listen-karaoke-panel`

## Goal

Turn 129a's `GET /api/lyrics` into something you can see on `/listen`: a
remembered Lyrics toggle that shows the playing song's lyrics under the
picture, the current line highlighted in time with the clip, in Japanese and
romaji, karaoke-style.

## Design reference

No mockup. The band follows Listen's existing look (the Now playing bar's
surface, tokens from `main.css`). Layout, fixed so a build cannot drift:

```
+------------------------------------------+
|              video / cover               |   .player-pane (shrinks)
+------------------------------------------+
|   previous line            (muted, small)|
|   CURRENT LINE JAPANESE        (large)   |   .lyrics-band, fixed height
|   current line romaji          (medium)  |
|   next line                (muted, small)|
+------------------------------------------+
|  Now playing bar + transport             |   .np-wrap (unchanged)
+------------------------------------------+
```

The band sits between the picture and the Now playing bar, as wide as the bar,
not over the picture, so it never collides with the player's controls pill,
Kai's veils, or the cover record. Its height is fixed so lines changing never
moves the layout; the player pane (`flex: 1`) gives up that height.

## In scope

- **Toggle:** a "Lyrics" `menu-toggle` in Listen's Display menu, off by
  default, remembered in `localStorage` (`gaqSrs:listenLyrics`).
- **Languages:** while Lyrics is on, Japanese and Romaji toggles under it,
  both on by default, remembered together (`gaqSrs:listenLyricsLang`). The
  last one on cannot be turned off.
- **Media clock:** a read-only `getMediaTime()` on `StudyMediaPlayer`, and
  `mediaTime(cardId)` on `ListenMediaPlayer` that answers from the plain
  player, or in Mix from the slot showing that card (never the tail).
- **Fetching:** for a library song (`currentLibraryCard` present), once its
  clip knows its length, `GET /api/lyrics?songId=&duration=`. If no length is
  known after 10 seconds (a clip still loading or failing), fetch without
  one. One request per song per page visit (a session `Map` keyed by
  `songId`), so Previous does not refetch. A reply for a song no longer on
  screen is dropped.
- **Sync:** while the band is showing, a `requestAnimationFrame` loop reads
  `mediaTime(currentCard.id)` and picks the active line: the last line whose
  `timeMs + offsetMs` is at or before the clip's time. Random start, play
  length, pause, and seeking all work unchanged, since it only reads the
  element's time.
- **Mix:** during an overlap the band follows `currentCard`, timed by the
  slot showing that card, so it never shows one song's lines on the other
  song's clock.
- **States in the band** (one short line each):

  | Reply / case | Band shows |
  |---|---|
  | waiting for the clip length or the reply | "Finding lyrics..." |
  | `synced`, before the first line or on a gap line | the next line, muted, after a note mark |
  | `synced` | previous / current / next |
  | `plain` | every line in a scrollable box, labelled "Not timed" |
  | `none` | "No lyrics found for this song" |
  | `offline` | "Lyrics need online mode the first time a song plays" |
  | `unavailable`, or the request failed | "Couldn't reach LRCLIB" + Retry |
  | catalog request (no library song) | "Lyrics are for library songs" |

- **Hide Info:** while `infoHidden`, the band's lines are blurred and inert,
  the way `StudyInfoPanel` is, and the plain box cannot scroll; Reveal lifts
  it with the rest.
- **Flip cards:** the band hides while Details or the Japanese breakdown is
  open, as the picture does.
- Real, selectable DOM text, `lang="ja"` on Japanese lines, so Migaku can
  attach.

## Out of scope

- Choosing another LRCLIB version, timing offset controls (129c). The band
  applies `offsetMs` from the reply, which is always 0 until then.
- A hotkey for Lyrics (can follow as a small fix through the hotkey
  registry).
- Lyrics on Study, Preview, or Party.
- Furigana over lyrics, word-by-word highlight, translations.
- Lyrics over the picture (subtitle style).

## Build loop

Build one step at a time, never the whole feature at once.

1. Plan mode lays out the step before any code.
2. The AI implements just that step.
3. It shows the diff (not full files); you read it and understand it.
4. You approve, then choose whether to commit a checkpoint or roll straight on.
   Checkpoints are optional; `/complete` makes the real feature-level commit at the end.

Never accept a step you haven't read. If a diff is too big to review, the step was too big, so split it.

## Build steps

- [x] **Step 1 - Pure lyric helpers** - `app/utils/listenLyrics.ts`: the
  client copy of `LyricsReply`/`LyricsLine`, `activeLyricIndex(lines,
  timeMs, offsetMs)` (binary search, -1 before the first line, null-time lines
  never active), `lyricWindow(lines, index)` returning `{ previous, current,
  upcoming }` where a gap line yields `current: null` with the next non-gap
  line as `upcoming`, `lyricsBandMessage(state)` for the table above,
  `parseLyricsLanguages(raw)` (both on by default, never both off), and
  `toggleLyricsLanguage(languages, key)` (refuses to turn off the last one).
  With `listenLyrics.test.ts`. *Done when:* `bun run test` passes with cases
  for before-first, an exact stamp, between stamps, after the last, offset
  shifting the answer, gaps, an empty list, plain (null-time) lines, every
  message, malformed or both-off stored languages, and the last-language
  refusal.
- [x] **Step 2 - Media clock, toggle, fetch, and a static band** -
  `getMediaTime` and `mediaTime(cardId)` on the two players; the
  `useListenLyrics` composable (enabled ref with storage, per-visit cache,
  stale-reply guard, waiting on the clip length with the 10s fallback,
  `retry()`, `reply` and `setReply`); the Lyrics toggle in the Display menu;
  and `ListenLyricsBand.vue` rendering the state messages and, for synced
  lyrics, the first three lines with no highlight yet. *Done when:* on
  `/listen` with Lyrics on, 紅蓮華 (song 1535) shows its first lines in
  Japanese and romaji; the `/api/lyrics` request carries a `duration` matching
  the clip; a catalog request shows the library-only note; turning Lyrics off
  removes the band and the picture grows back; the toggle survives a reload;
  the network panel shows one `/api/lyrics` request per song and none on
  Previous.
- [x] **Step 3 - Live sync** - the rAF loop in the composable, running only
  while the band is showing, setting the active index only when it changes;
  the band renders `lyricWindow` around it. *Done when:* playing 紅蓮華 the
  highlighted line changes within about a quarter second of the sung line;
  pausing holds it; dragging the scrubber jumps it; with Random start the
  band opens on the right line; with Mix on, the band switches to the
  incoming song at the handoff and follows that song; a Performance recording
  with Lyrics off shows no lyric rAF callbacks.
- [x] **Step 4 - Languages, Hide Info, flip cards, plain lyrics** - the
  Japanese and Romaji toggles drive the band, Hide Info blurs and inerts it,
  Details and the Japanese breakdown hide it, the plain-lyrics scroll box,
  Retry on `unavailable`, and narrow-window (820px) sizes. *Done when:* each
  language toggle hides its row and the last one cannot be turned off; with
  Hide Info on the lines are blurred and unselectable until Reveal; D and J
  hide the band and closing them brings it back; a song with only plain
  lyrics shows the scroll box; blocking `/api/lyrics` in DevTools for a new
  song shows Retry, and Retry fetches again once unblocked; at 800px wide the
  band and the Now playing bar both fit (`bun run measure /listen --size
  800x700 --select .lyrics-band,.np-wrap`).

## Verification (2026-11-29)

Browser evidence from playwright-cli on the dev server; screenshots in the
session scratchpad (`129b-step2-band.png`, `129b-menu.png`,
`129b-hidden.png`, `129b-plain.png`, `129b-narrow.png`).

- **Fetch:** unravel (song 7205) requested `/api/lyrics?songId=7205&duration=87.01`,
  the clip's real length. One request per song per visit; Previous and
  turning Lyrics off and on did not refetch. A catalog request showed "Lyrics
  are for library songs".
- **Sync:** clip time against LRCLIB stamps matched (4.83s showed the 4.18s
  line, 8.03s the 7.75s line). Pause held the line; setting the time to 45s
  while paused jumped to the 41.78s line. Random start opened at 21.75s on the
  18.50s line.
- **Mix:** with a 15s play length and a 2s fade the band switched to the
  incoming song during the overlap (`t=13.7/0.4`).
- **Loop:** about 95 lyric frames in 2s with Lyrics on; 0 with Lyrics off and
  0 with Details covering the band.
- **States:** languages (each row hides, the last one locks, stored), Hide Info
  (`blur(9px)`, inert, Reveal clears), D and J hide the band, plain lyrics
  (mocked reply) show the "Not timed" scroll box, a 503 shows Retry and Retry
  refetches.
- `bun run test`: 222 files, 2946 tests passed. Build passed (scratch output
  dir), no warnings. Console: 0 errors.

**Deviations from the spec, as built:**

- *Narrow windows:* the step 4 done-when asked for the band and the Now
  playing bar to both fit at 800x700. Below 820px Listen is already a
  scrolling page without lyrics (800x600 with Lyrics off scrolls 681px in a
  600px window), because the 16:9 frame is bound by width there and cannot
  shrink. The band scrolls with the page at that size. Above 820px the frame
  shrinks to make room (1100x700 with Lyrics on fits exactly). Fitting narrow
  windows would mean changing the shared player's CSS, out of scope.
- *Bug found and fixed in step 3:* the loop exited when the playlist finished
  (no current song) and nothing restarted it on Play again of the same song;
  it now keeps looping while it should run and skips frames with no song.
- *Added to step 2:* `shouldKeepLyrics` and `lyricsFetchLength` moved into
  `listenLyrics.ts` with tests, as the Testing section allowed.

## Files / areas

- `nuxt-app/app/utils/listenLyrics.ts` + `listenLyrics.test.ts` (new, pure)
- `nuxt-app/app/composables/useListenLyrics.ts` (new)
- `nuxt-app/app/components/listen/ListenLyricsBand.vue` (new)
- `nuxt-app/app/components/listen/ListenMediaPlayer.vue` (`mediaTime`)
- `nuxt-app/app/components/study/StudyMediaPlayer.vue` (`getMediaTime` in
  `defineExpose`, nothing else)
- `nuxt-app/app/pages/listen/index.vue` (menu toggles, band placement)

## Data / contracts

No server, schema, or route change. Client copy of 129a's reply, fields in
the server's order (`server/utils/songLyrics.ts`):

```ts
export interface LyricsLine { timeMs: number | null; japanese: string | null; romaji: string | null }
export interface LyricsReply {
  songId: number;
  status: "synced" | "plain" | "none" | "offline" | "unavailable";
  lrclibId: number | null;
  durationSec: number | null;
  offsetMs: number;
  lines: LyricsLine[];
}
export interface LyricsLanguages { japanese: boolean; romaji: boolean }
```

Player clock (load-bearing for step 3 and 129c's timing check):

```ts
// StudyMediaPlayer, via defineExpose
getMediaTime(): { currentTime: number; duration: number | null } | null
// ListenMediaPlayer, via defineExpose
mediaTime(cardId: number): { currentTime: number; duration: number | null } | null
```

Load-bearing for 129c, which adds the version picker and offset controls to
this band: `useListenLyrics` exposes the current `reply` and `setReply(reply)`
(which also updates the per-visit cache), and the band takes `offsetMs` from
the reply, never from its own state.

`localStorage`: `gaqSrs:listenLyrics` (`"1"` or `"0"`),
`gaqSrs:listenLyricsLang` (JSON `LyricsLanguages`).

## Testing

Vitest is on. Step 1 is the only new in-scope logic and ships
`listenLyrics.test.ts`. Steps 2-4 are UI and integration: browser evidence
(playwright-cli screenshots of each band state, the network panel for request
counts and the `duration` param, `bun run measure` for the narrow layout) plus
`bun run test` and the build. If the composable grows non-trivial pure logic
(for example the stale-reply rule or the 10s fallback decision), move it into
`listenLyrics.ts` and test it there.

## Notes for the AI

- Client only. The band never calls LRCLIB; it only calls `/api/lyrics`.
- `StudyMediaPlayer.vue` is 2,300 lines and shared with Study and Preview:
  the only change there is one exposed read-only function. No new props or
  emits.
- The first-fetch length matters: 129a stores the version picked on a song's
  first request and later requests ignore `duration`. Never send a guessed
  length; the 10s fallback sends none.
- The rAF loop stops when Lyrics is off, the band is hidden (flip card), the
  page unmounts, or `document.hidden`. Update the active index ref only when
  it changes, so Vue does not re-render 60 times a second.
- Follow the existing remembered-toggle pattern (`useAutoplayNext`,
  `gaqSrs:listenDetails`): read in `onMounted`, write in a try/catch.
- `ListenMediaPlayer` already gets each managed slot's instance in `bindPort`;
  keep those instances in a local `Map` by slot id for `mediaTime`.
- No em dashes; comments only for the why.
