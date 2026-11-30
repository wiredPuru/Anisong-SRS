# Feature: Fix lists both sources

**From build-plan:** feature 131c (parent 131, kara.moe karaoke lyrics)
**Status:** verified
**Branch:** `feature/131c-fix-lists-both-sources`

## Goal

Listen's Fix window (129c) lists kara.moe karaokes alongside LRCLIB versions,
so a user can move a song from LRCLIB to kara.moe (syllable karaoke) or back
(Japanese text), and the timing shift works the same whichever source is in
use. Today a song can only leave kara.moe, never return to it, and only the
automatic first-play pick (131a) ever chooses a kara.moe file.

## What already holds (checked at intake)

- `PUT /api/lyrics/offset` (`setLyricsOffset`) is source-agnostic, and 131b's
  `karaokeSweepFraction`/`activeLyricIndex` already apply `offsetMs` to
  kara.moe lines. kara.moe replies are always `status: "synced"`, so the
  modal's Timing section already shows for them.
- One real bug: the modal's `watch(() => props.reply.lrclibId)` resyncs
  `savedOffset` after a version change. A kara.moe choice leaves `lrclibId`
  null, so switching between two kara.moe files (or LRCLIB-none to kara.moe)
  would not resync, and the next shift could skip its save. Step 4 fixes it.
- Choosing an LRCLIB version or "No lyrics" already stamps
  `karamoeCheckedAt` (131a), keeping the song off kara.moe. Unchanged.

## In scope

- **kara.moe candidates (pure)** - `rankKaraokeVersions(records, target)` in
  `server/utils/karaokeMatch.ts`: records with a lyrics file whose
  `aniListIds` include the song's anime (a karaoke of another show is never
  listed). `titleMatch` = the same type and folded-title test `pickKaraoke`
  uses. Order: title matches first, then closest length to the clip (unknown
  length last), then kara.moe's order. `pickKaraoke` keeps its behaviour and
  shares the match predicate rather than duplicating it.
- **List both** - `listLyricsVersions` searches LRCLIB and kara.moe in
  parallel. Each source fails on its own: an LRCLIB outage still lists
  kara.moe and the reverse. The reply reports a status per source and names
  the version in use by source and id.
- **Choose kara.moe** - `PUT /api/lyrics` accepts `{ songId, karamoeKid }`
  as well as today's `{ songId, lrclibId }` (exactly one of the two keys).
  The server re-runs the kara.moe title search for the song and looks the
  kid up in it (no unverified single-kara endpoint), downloads its `.ass`,
  refuses a file with no karaoke lines, and stores it with
  `karaokeStoredValues` (offset reset to 0, checked stamp). A kid not among
  the song's results is 404; offline 409; outage 503; nothing stored on any
  failure.
- **Modal** - two groups: "Karaoke (kara.moe)" and "LRCLIB", each with its
  own loading, empty, offline and outage message and Retry. kara.moe rows
  show title, singers, length ("-:--" when unknown), "Syllable timed",
  "Romaji only", "Title differs" when not a title match, and "In use" when
  its kid is the reply's `karamoeKid`. "In use" on an LRCLIB row also
  requires `source === "lrclib"`. A small line under the kara.moe heading
  credits "Karaoke Mugen base, ODbL 1.0". The `savedOffset` resync watches
  source plus both ids. Loading label becomes "Searching lyrics".

## Out of scope

- Japanese text for kara.moe songs (decided at intake: romaji only).
- kara.moe non-default `lyrics_infos` versions, karaokes filed under another
  anime, a source-order setting, and any change to the automatic first-play
  pick (131a).
- Changing the offset range, step, or how the sweep applies it.

## Build loop

Build one step at a time, never the whole feature at once.

1. Plan mode lays out the step before any code.
2. The AI implements just that step.
3. It shows the diff (not full files); you read it and understand it.
4. You approve, then choose whether to commit a checkpoint or roll straight on.
   Checkpoints are optional; `/complete` makes the real feature-level commit at the end.

Never accept a step you haven't read. If a diff is too big to review, the step was too big, so split it.

## Build steps

- [x] **Step 1 - Rank kara.moe candidates** - `rankKaraokeVersions` and a
  shared match predicate in `karaokeMatch.ts`. *Done when:* `bun run test`
  passes with cases for: another anime's record dropped; no lyrics file
  dropped; a type or title mismatch kept but last and flagged; closest length
  first among matches; unknown length after known; no clip keeps kara.moe's
  order; a null slot type lists nothing as a title match; and the existing
  `pickKaraoke` tests unchanged and green.
- [x] **Step 2 - List both sources** - `listLyricsVersions` and
  `GET /api/lyrics/versions` return the new `LyricsVersionsReply`, with the
  client copy in `app/utils/listenLyrics.ts` updated in the same order. The
  modal keeps working on the LRCLIB group only (minimal edit to read the new
  shape). *Done when:* `songLyrics.test.ts` covers both lists merged, each
  source's outage alone, offline for both, and the in-use fields for an
  LRCLIB row, a kara.moe row and no row; on the dev server
  `GET /api/lyrics/versions?songId=1535` lists 紅蓮華's kara.moe karaoke
  (title match) plus LRCLIB versions; the Fix window still lists and picks
  LRCLIB versions.
- [x] **Step 3 - Choose a kara.moe version** - `parseLyricsVersionBody`
  accepts exactly one of `lrclibId` and `karamoeKid` (non-empty string, at
  most 64 chars); `chooseKaraokeVersion` plus the PUT route's failures.
  *Done when:* tests cover the body parser (both keys, neither, bad kid), a
  kara.moe choice overwriting an LRCLIB row with offset 0 and
  `source: "karamoe"`, an unknown kid as `versionNotFound`, an empty `.ass`
  refused, and offline/outage leaving the row alone; on the dev server a
  `PUT` with 紅蓮華's kid after moving it to LRCLIB returns syllable lines,
  and a later `GET /api/lyrics` stays kara.moe.
- [x] **Step 4 - Modal lists both** - the two groups, kara.moe rows and
  choosing, per-source messages, the attribution line, and the
  `savedOffset` watch fix. *Done when (browser, Listen on 紅蓮華):* the Fix
  window shows both groups with the kara.moe row "In use"; picking an LRCLIB
  version brings Japanese back in the band; picking the kara.moe row again
  restores the syllable sweep; Later 0.5s on the kara.moe song moves the
  sweep and survives a reload (`sqlite3` shows `offset_ms = 500`); with
  kara.moe unreachable (blocked host or mocked) the LRCLIB group still lists
  and the kara.moe group says it couldn't reach kara.moe; screenshots of
  both groups.

## Files / areas

- `nuxt-app/server/utils/karaokeMatch.ts` + test
- `nuxt-app/server/utils/songLyrics.ts` + test
- `nuxt-app/server/api/lyrics.put.ts`, `nuxt-app/server/api/lyrics/versions.get.ts`
- `nuxt-app/app/utils/listenLyrics.ts` (client type copies, length format for null)
- `nuxt-app/app/components/listen/ListenLyricsFixModal.vue`

## Data / contracts

Load-bearing (server in `songLyrics.ts`, client copy in `listenLyrics.ts`,
same field order):

```ts
export type VersionsStatus = "ok" | "offline" | "unavailable";

export type LyricsVersion =
  | { source: "lrclib"; lrclibId: number; trackName: string; artistName: string;
      durationSec: number; synced: boolean; japanese: boolean; titleMatch: boolean }
  | { source: "karamoe"; karamoeKid: string; trackName: string; artistName: string; // singers joined ", "
      durationSec: number | null; titleMatch: boolean };

export interface LyricsVersionsReply {
  songId: number;
  lrclibStatus: VersionsStatus;
  karamoeStatus: VersionsStatus;
  currentSource: LyricsSource | null;   // null when the song has no row yet
  currentLrclibId: number | null;
  currentKaramoeKid: string | null;
  versions: LyricsVersion[];            // kara.moe first, then LRCLIB, each in rank order
}
```

`PUT /api/lyrics` body: `{ songId, lrclibId: number | null }` (unchanged) or
`{ songId, karamoeKid: string }`. Returns `LyricsReply` either way.
`ChooseLyricsOutcome` gains nothing new: `versionNotFound` covers an unknown
kid or an `.ass` with no karaoke lines (message names the source).

The old single `status` field on `LyricsVersionsReply` is removed; the modal
is its only consumer.

## Testing

Vitest is on. Step 1 is pure logic with unit tests. Steps 2-3 extend
`songLyrics.test.ts` (kara.moe and LRCLIB clients mocked as the existing
tests already do) plus dev-server `curl` checks. Step 4 is UI: browser
screenshots and `sqlite3` reads, then `bun run test` and the build to a
scratch output dir.

## Notes for the AI

- Server only talks to kara.moe through `server/lib/karamoe.ts`; never from
  the browser.
- A kara.moe failure must never hide the LRCLIB list, and the reverse.
- Restore 紅蓮華 (song 1535) to kara.moe with offset 0 after browser testing.
- No em dashes in code, comments or copy.
