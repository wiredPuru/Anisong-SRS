# Feature: Fix a bad lyrics match

**From build-plan:** feature 129c (parent 129, Listen lyrics)
**Status:** verified
**Branch:** `feature/129c-fix-lyrics-match`

## Goal

When Listen's lyrics band shows the wrong lyrics, or lyrics that run ahead of
or behind the clip, let the user fix it from the band: pick another LRCLIB
version from a list, and shift the timing in 0.5s steps with a reset. Both
are saved on the song's `song_lyrics` row, so the fix holds on every later
play, offline included.

## Design reference

No mockup. A small "Fix" button in the band's top-right corner opens a modal
in Listen's existing modal style (`.backdrop > .panel`, 2px `--outline`):

```
+------------------------------------------------+
| Fix lyrics - <song title>                  [x] |
|------------------------------------------------|
| Timing        [- 0.5s]  +1.0s  [+ 0.5s] [Reset]|   synced only
|               "Lyrics later" / "earlier" hint  |
|------------------------------------------------|
| Versions                                       |
|  (*) 紅蓮華 - LiSA    1:30  Synced  JP  In use  |
|  ( ) Gurenge - LiSA   3:58  Synced  JP         |
|  ( ) Gurenge - LiSA   3:58  Plain   Romaji     |
|  ( ) Other title...   2:01  Synced  JP  Title differs |
|  [ No lyrics for this song ]                   |
+------------------------------------------------+
```

## In scope

- **Version list (server):** `GET /api/lyrics/versions?songId=` runs 129a's
  two LRCLIB title searches live (never cached) and returns every
  non-instrumental entry that has synced or plain text, in the picker's order
  (synced, Japanese, closest to the clip length, LRCLIB order). Entries whose
  title fails `titleMatches` are kept, ranked after the matching ones and
  flagged, since a strict title match is one cause of a bad or missing
  match. Online only.
- **Choose a version (server):** `PUT /api/lyrics` `{ songId, lrclibId }`
  fetches that one record by id (LRCLIB `GET /api/get/<id>`, checked live
  2026-11-29), overwrites the song's row (inserting one if none exists),
  resets `offsetMs` to 0 because another version has its own timing, and
  returns the new `LyricsReply`. Online only.
- **No lyrics (server):** `lrclibId: null` in the same `PUT` stores the
  "checked, none found" row, for a song where every version is wrong.
- **Timing (server):** `PUT /api/lyrics/offset` `{ songId, offsetMs }` updates
  only `offset_ms` on an existing row and returns the reply. Works offline.
  `offsetMs` is an integer multiple of 500 within -30000..30000; anything
  else is a 400, and a song with no row a 404.
- **Fix button:** in the band corner, shown for a library song whose reply is
  `synced`, `plain`, or `none` (not loading, offline, unavailable, or a
  catalog request). Hidden while Hide Info is on, since the version list names
  the song.
- **Fix modal** (`ListenLyricsFixModal.vue`):
  - Timing row, `synced` only: Earlier / Later in 0.5s steps, the current
    shift shown as `+1.0s`, Reset to 0. Each click applies at once through
    `useListenLyrics().setReply` so the band moves while the song plays, and
    is saved debounced (400ms after the last click). A failed save restores
    the last saved value and shows the error.
  - Versions: loaded on open, the in-use one marked by `lrclibId`. Each row
    shows title, artist, length (m:ss), Synced or Plain, Japanese or Romaji
    only, and "Title differs" when flagged. Picking one saves it, swaps the
    band through `setReply`, and marks it in use. A "No lyrics for this song"
    action stores none.
  - States: loading, offline ("Choosing a version needs online mode";
    timing still works), LRCLIB failure with Retry, an empty list ("LRCLIB
    has no other versions").
- **Hotkeys and playback:** while the modal is open Listen's hotkeys are off
  (as with `editingCard`), and playback keeps running so timing can be judged
  by ear. Escape and the backdrop close it.

## Out of scope

- Searching LRCLIB by a typed title or artist (only the song's own two
  titles are searched). Can follow as a fix if title mismatches prove common.
- Fine offsets below 0.5s, per-line timing edits, editing lyric text.
- Re-fetching automatically when a song's title or artist is edited.
- A hotkey for the Fix modal; lyrics on Study, Preview, or Party.

## Build loop

Build one step at a time, never the whole feature at once.

1. Plan mode lays out the step before any code.
2. The AI implements just that step.
3. It shows the diff (not full files); you read it and understand it.
4. You approve, then choose whether to commit a checkpoint or roll straight on.
   Checkpoints are optional; `/complete` makes the real feature-level commit at the end.

Never accept a step you haven't read. If a diff is too big to review, the step was too big, so split it.

## Build steps

- [x] **Step 1 - Ranking and validators (pure)** - in `server/utils/lyrics.ts`,
  `rankLyricsVersions(candidates, titles, clipDurationSec?)` returning the
  usable candidates in picker order with `titleMatch`, `synced`, `japanese`
  per entry (title-mismatched ones after the matching ones);
  `pickLyricsVersion` becomes the first title-matching entry of that ranking,
  so 129a's behaviour and tests are unchanged. In `songLyrics.ts`,
  `parseLyricsVersionBody` (`songId` positive integer, `lrclibId` positive
  integer or null) and `parseLyricsOffsetBody` (`offsetMs` integer, multiple
  of 500, within +-30000). *Done when:* `bun run test` passes with 129a's
  picker cases untouched plus cases for mismatched titles ranked last and
  flagged, instrumental and empty entries dropped, and each validator's
  accepted and rejected inputs (non-integer, 250, 30500, missing fields,
  strings).
- [x] **Step 2 - Server operations** - `getLrclibRecord(id)` in `lrclib.ts`
  (`assertOnline`, timeout, 404 -> null, other failures
  `ProviderUnavailableError`); in `songLyrics.ts`, `listLyricsVersions`,
  `chooseLyricsVersion`, and `setLyricsOffset`. No routes yet. *Done when:*
  `lrclib.test.ts` covers `getLrclibRecord` (URL, 404, 5xx) and
  `offlineProviders.test.ts` its offline case; `songLyrics.test.ts` covers
  choosing a version (row overwritten, offset reset to 0, reply rebuilt),
  choosing on a song with no row (inserted), choosing null (none row), an id
  LRCLIB does not know (row untouched), offline (row untouched), the offset
  update (other columns untouched) and its missing-row case, and the versions
  list's `currentLrclibId`, ranking, and offline/unavailable statuses.
- [x] **Step 3 - Routes** - `server/api/lyrics/versions.get.ts`,
  `server/api/lyrics.put.ts`, `server/api/lyrics/offset.put.ts`, mapping the
  operations' outcomes to the status codes below. *Done when:* against the
  dev server `curl` shows a versions list for song 1535 with the in-use one
  matching `GET /api/lyrics`, a `PUT` switching versions (then `GET` returns
  the new `lrclibId` with `offsetMs: 0`), an offset `PUT` working with Offline
  mode on, and a 400 for `offsetMs: 250`.
- [x] **Step 4 - Fix modal** - `ListenLyricsFixModal.vue` with the version
  list and No lyrics action, the Fix button in `ListenLyricsBand.vue`
  (emitting `fix`), and the modal wired in `listen/index.vue` with hotkeys
  off while open. *Done when:* on `/listen` the Fix button appears for a
  synced song and not while Hide Info is on or for a catalog request; the
  list marks the in-use version; picking another swaps the band's lines and
  survives a reload; No lyrics shows "No lyrics found for this song"; with
  Offline mode on the list shows the online-mode note; Space and arrow keys
  do nothing while the modal is open; the modal closes when the playlist
  moves to the next song.
- [x] **Step 5 - Timing controls** - the timing row with optimistic apply,
  debounced save, revert on failure, and Reset; pure helpers
  (`stepLyricsOffset(offsetMs, direction)` clamped to +-30000,
  `formatLyricsOffset(ms)` -> `+1.0s` / `0.0s` / `-0.5s`) in
  `app/utils/listenLyrics.ts` with tests. *Done when:* `bun run test` passes
  with the helper cases; pressing Later twice while 紅蓮華 plays moves the
  highlighted line about a second later and the network panel shows one
  `PUT /api/lyrics/offset` with `1000`; after a reload the shift holds; Reset
  saves 0; the row is absent for a plain-lyrics song; blocking the offset
  route in DevTools restores the previous shift with an error shown.

## Verification (2026-11-29)

Browser evidence from playwright-cli on the dev server, Listen scoped to
Demon Slayer (anime 533, song 1535); screenshots in the session scratchpad
(`129c-modal.png`, `129c-offline.png`, `129c-timing.png`). Song 1535 was put
back on its original version (18858100) with a 0 offset afterwards.

- **Routes (curl):** versions listed 20 entries with the in-use one matching
  `GET /api/lyrics`; `PUT /api/lyrics` switched to the 90s version with
  `offsetMs: 0`; the offset route worked with Offline mode on, while
  choosing a version answered 409; 400 for `offsetMs: 250`, 404 for a song
  with no row and for an unknown LRCLIB id.
- **Modal:** the versions request carried the clip's `duration=89.51`; the
  in-use version was marked; picking the 1:30 version swapped the band to its
  romaji lines and held after a reload; No lyrics showed "No lyrics found for
  this song"; offline showed "Choosing a version needs online mode."; the Fix
  button was gone under Hide Info; D did nothing while the modal was open and
  Escape closed it.
- **Timing:** four rapid Earlier clicks sent one `PUT` (-1000); at 15.0s the
  -1.0s shift made the 15.61s gap line active, Reset brought back line 1 and
  saved 0; +1.0s survived a reload; a 503 on the offset route restored 0.0s
  with "Couldn't save the timing."; a mocked plain reply showed no timing row.
- `bun run test`: 222 files, 2971 tests passed. Build passed (scratch output
  dir). No typechecker is installed (`nuxi typecheck` asks for vue-tsc), so
  the build is the type gate.

**Deviations, as built:**

- The modal closes when the playlist reloads, which also happens when
  Offline mode changes in another tab (network mode is polled every 5s). This
  follows the "close on song change" rule.
- The one console error seen, a 409 from `/api/cards/download`, is Auto
  Download racing a reload, not this feature.

**Follow-up before merge (2026-11-29):** "No lyrics found" and the
catalog-song note now show as a one-line pill (`isSlimLyricsState` in
`app/utils/listenLyrics.ts`, tested) with Fix inline, 33px instead of 136px,
so the picture gets the space back. Loading, offline and outage states keep
the full height so the band does not jump when lyrics arrive.

## Files / areas

- `nuxt-app/server/utils/lyrics.ts` + `lyrics.test.ts` (ranking)
- `nuxt-app/server/lib/lrclib.ts` + `lrclib.test.ts` (`getLrclibRecord`)
- `nuxt-app/server/utils/songLyrics.ts` + `songLyrics.test.ts`
- `nuxt-app/server/api/lyrics.put.ts`, `server/api/lyrics/versions.get.ts`,
  `server/api/lyrics/offset.put.ts` (new; `lyrics.get.ts` unchanged)
- `nuxt-app/server/lib/offlineProviders.test.ts` (one case for `getLrclibRecord`)
- `nuxt-app/app/utils/listenLyrics.ts` + `listenLyrics.test.ts`
- `nuxt-app/app/components/listen/ListenLyricsFixModal.vue` (new)
- `nuxt-app/app/components/listen/ListenLyricsBand.vue` (Fix button)
- `nuxt-app/app/pages/listen/index.vue` (modal, hotkey guard)

## Data / contracts

No schema change: `song_lyrics.offset_ms` and `lrclib_id` already exist (129a).
`LyricsReply` is unchanged.

```ts
// GET /api/lyrics/versions?songId=
interface LyricsVersion {
  lrclibId: number;
  trackName: string;
  artistName: string;
  durationSec: number;
  synced: boolean;
  japanese: boolean;
  titleMatch: boolean;
}
interface LyricsVersionsReply {
  songId: number;
  status: "ok" | "offline" | "unavailable";
  currentLrclibId: number | null;
  versions: LyricsVersion[];   // [] unless status is "ok"
}

// PUT /api/lyrics            { songId: number; lrclibId: number | null } -> LyricsReply
// PUT /api/lyrics/offset     { songId: number; offsetMs: number }        -> LyricsReply
```

Status codes: 400 bad body, 404 unknown song (or no row for the offset
route, or an `lrclibId` LRCLIB does not know), 409 offline on `PUT
/api/lyrics`, 503 LRCLIB unreachable. The versions route reports offline and
outages as a `status`, like `GET /api/lyrics`.

Offset sign (matches 129b's `activeLyricIndex`, `timeMs + offsetMs`): positive
shows each line later, labelled "Later".

## Testing

Vitest is on. Steps 1, 2, and 5 ship tests for their logic (ranking,
validators, the LRCLIB call, the three `songLyrics.ts` operations against an
in-memory migrated DB, the offset helpers). Steps 3-4 and the UI half of step 5
are integration: playwright-cli screenshots of the modal states, the network
panel for request bodies, and a reload to prove persistence. Final gate:
`bun run test` and the build (to a scratch output dir, as 129a/129b did, so
a running party server's `.output` is untouched).

## Notes for the AI

- Follow feature 118's `kanji/story` route layout and 129a's split: the lib
  does HTTP, `songLyrics.ts` owns the row and reply, routes only validate.
- Reuse 129a's `replyFromRow` to build replies, so romaji and line building
  stay in one place.
- `chooseLyricsVersion` writes with an upsert (`onConflictDoUpdate`), not
  insert-then-update.
- The versions list needs the clip length for ranking: the modal sends the
  `duration` the band already used when it has one (`mediaTime(cardId)`).
- `setReply` is 129b's load-bearing hook for this; the band reads `offsetMs`
  from the reply, never its own state. Do not add offset state to the band.
- Debounce timers and in-flight saves must not apply to a different song if
  the playlist moves on while the modal is open; close the modal when
  `currentCard` changes.
- No em dashes; comments only for the why.
