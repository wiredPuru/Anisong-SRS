# Feature: Discover - endless new songs in Listen

**From build-plan:** feature 174a
**Status:** verified
**Completed:** 2026-12-30

## Goal

Listen can only play a deck, so new music has to be known by name and searched
for. Discover plays online songs that are not in the library, one after another,
by a difficulty mix, and remembers what it played so songs do not come round
again soon.

## In scope

- `/listen?type=discover`: a "Discover new songs" row in Listen's deck picker.
- The difficulty mix from party mode: Very easy, Easy, Medium and Hard with an
  amount each, or Random. Default Random, remembered in the browser.
- Songs that already have a card are never played. Other songs from a show in
  the library are allowed.
- A song rests for 500 played songs, a series for 100, an artist for 10. This is
  saved, and is separate from party's own history.
- Songs keep arriving ahead of the current one until the user leaves.
- Listen's Hide Info, Auto Reveal, Autoplay, Mix, song requests and hotkeys work
  as they do for any online song.

## Out of scope

- 174b: Add to library from the player, a target deck, Not interested, and the
  Recently played list. Until then a song can be kept through Search songs.
- Song popularity, show filters and an opening/ending mix (not wanted at intake).
- Lyrics for Discover songs. Lyrics are saved per library song.
- Any change to party's endless queue, or to Study.

## Build loop

One step at a time: build it, show the diff, get approval, then an optional
checkpoint commit. `/complete` makes the feature commit.

## Build steps

- [x] **Step 1 - History and the rules** - the `discover_play` table (migration
  `0070`), and `server/utils/discoverRules.ts` (pure): the request parser, the
  "already have it" check, and which songs are resting. *Done when:* tests cover
  malformed bodies, a song matched by show and title despite different spacing
  or punctuation, another song of the same show not matching, and the 500-song
  rest; the migration applies on a copy of the database.
- [x] **Step 2 - Picking songs** - `server/utils/discover.ts` and the two routes.
  Uses `pickCatalogSongs` with no filters, plus a new optional `skip` test on its
  request. *Done when:* tests with a faked picker show owned and resting songs
  left out, a second season of a resting series given back, and the rest easing
  off when nothing else is left; the live route returns 5 playable songs for
  Random and for a two-difficulty mix, none of them in the library.
- [x] **Step 3 - The endless queue** - `useListenSession` takes the Discover
  scope: first batch, topping up when 4 or fewer songs are ahead, never
  "finished", and reporting a song once it really starts playing. *Done when:*
  tests cover appending without duplicates, requests staying ahead of Discover
  songs, waiting at the end and moving on when a batch lands, a changed mix
  replacing only songs still to come, and late replies being ignored after
  leaving.
- [x] **Step 4 - Difficulty control** - pull the difficulty half of
  `PartySongPicks.vue` into a shared `DifficultyMixPicker.vue`, with party
  looking and working as before. *Done when:* the party endless and looting
  panels are unchanged in the browser, and the build passes.
- [x] **Step 5 - Discover in Listen** - the picker row, a Difficulty button in the
  header, "Song N" instead of "N / total", and the loading, empty, error,
  offline and blocked states. Shuffle and Filters are hidden in Discover, since
  neither applies. *Done when:* in the browser, Discover plays at least 10 songs
  in a row by itself with Autoplay on, a changed mix applies after the current
  song, a reload does not replay them, each state below shows its message, and
  playing a deck works as before.

## States

| When | What Listen shows |
|---|---|
| First batch loading | "Finding new songs" |
| Next pressed before a batch lands | "Finding more songs", then it plays by itself |
| A batch fails with songs still queued | Nothing; it tries again on the next song |
| A batch fails with none left | The error and Try again |
| No song for this mix | "No new songs at this difficulty" and the difficulty control |
| Offline mode | That Discover needs online mode |
| Clip source is AnimeThemes only | That Discover's clips come from AnisongDB, with a link to Settings |

## Files / areas

- `server/db/schema.ts`, `server/db/migrations/0070_*`
- `server/utils/discoverRules.ts`, `discover.ts`, `discoverHistory.ts` (new, tests
  beside the first two); `partyCatalogPicker.ts` (`skip`); `songPopularity.ts`
  (export its title key)
- `server/api/listen/discover/next.post.ts`, `played.post.ts` (new)
- `app/composables/useListenSession.ts`, `app/utils/listenRequestQueue.ts`, and
  their tests; `app/utils/discover.ts` (new: saved mix, request body)
- `app/components/party/PartySongPicks.vue`, a shared `DifficultyMixPicker.vue`
- `app/components/study/StudyScopePicker.vue` (Discover row only when asked, so
  Study never shows it), `app/pages/listen/index.vue`

## Data / contracts

**Load-bearing** (174b reads both):

```ts
// discover_play, one row per song, newest play last; the newest 500 are kept.
{ id, annSongId /* unique */, song: DiscoverSong /* JSON */, playedAt }

interface DiscoverSong extends ListenCatalogSong {
  annSongId: number;
  tier: "veryEasy" | "easy" | "medium" | "hard" | null; // null for Random
}
```

- `POST /api/listen/discover/next` `{ difficulties, upcoming }` -> `{ songs }`, empty when the mix has nothing left.
  `difficulties` is checked by `parseDifficulties(value, true)`. `upcoming` is
  the songs queued but not played yet, at most 20, so they count for spacing.
  5 songs a batch. Calls `assertOnline()`.
- `POST /api/listen/discover/played` `{ song }` -> `{ ok: true }`. Playing a song
  again moves its row to the newest place.
- Browser: `localStorage` `gaqSrs:discoverDifficulties`.
- No `Card`, `CardTrack`, `ReviewLog`, `Song` or deck row is written.

## Testing

- `bun run test` covers steps 1 to 3 as listed. Steps 4 and 5 ride on the browser
  and the build.
- Live check: compare a few returned songs with the library by hand.
- Regression: play a deck, request a song during it, and finish the playlist.

## Notes for the AI

- "Already have it" means a `Song` with a `Card`, suspended and known included.
  Match on AniList id and folded title (romaji or native), never on slot: the
  two providers number slots differently (60a). The same title by the same
  artist counts in any show, since later seasons reuse old openings.
- Drop songs with no AniList id. They cannot be added later, and
  `ListenCatalogSong` needs one.
- Resting song ids go in the picker's `queued` set. If nothing comes back, try
  again with only the last 50 resting before returning none.
- `skip` only needs to work in the picker's grid path. Discover sends no show
  filters or popularity, so the show pool is never used.
- Series come from `seriesOfShow` and `loadSeries`. Party's `fetchSpacedBatch` is
  tied to party queue items; follow its give-back rule here and leave it alone.
- Insert songs follow the existing setting, through `catalogSongFilters(null, ...)`.
- Do not widen `StudyScope`: Study and the server share it. Listen gets its own
  scope type with Discover added.
- Songs that failed to load are not reported as played.
- Only Discover's own songs are saved as played, not requested ones.
- Mix needs the next song early, so 4 ahead also keeps crossfades working.

## Verification

- 3,924 unit tests and the production build pass.
- Headless Chrome on a copy of the library: 11 songs in a row by themselves with
  each saved once, a changed mix from the next song, Next pressed past the end,
  Mix crossfades, a reload, every message in the States table, a phone-sized
  window, and a deck playing as before.
- Party's endless panel shows the shared difficulty control as before.
