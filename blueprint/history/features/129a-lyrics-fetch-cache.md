# Feature: Lyrics fetch and cache

**From build-plan:** feature 129a (parent 129, Listen lyrics)
**Status:** verified
**Branch:** `feature/129a-lyrics-fetch-cache`

## Goal

Give the server one call that returns a library song's lyrics as timed lines,
each in Japanese and romaji, ready for 129b's karaoke panel to follow the
clip. Lyrics come from LRCLIB and are cached per song in SQLite, so each song
is fetched once and a song played before still has lyrics offline. No UI.

## In scope

- `song_lyrics` table (Drizzle schema plus generated migration), one row per
  song, including a "checked, none found" row.
- A pure LRC parser: `[mm:ss.xx]` stamps (several stamps on one line, and
  2- or 3-digit fractions), blank lines kept as gaps, metadata tags such as
  `[ar:...]` and `[offset:...]` dropped, lines sorted by time.
- A pure version picker that ranks LRCLIB search results: drop instrumental
  and empty entries, drop results whose track name does not match the song's
  romaji or native title, then prefer synced over plain, Japanese script over
  romaji only, then the length closest to the clip's length when one is
  given, otherwise LRCLIB's own order.
- An LRCLIB client, `server/lib/lrclib.ts`: `GET /api/search` with
  `track_name` and `artist_name`, run once with the romaji title and once with
  the native title (when it differs), results merged by id. Uses
  `assertOnline()`, the shared `USER_AGENT`, a 10s timeout, and
  `ProviderUnavailableError`, as `rtkStories.ts` does.
- Romaji generation: a `toRomaji(text)` helper beside `toKanaText` in
  `server/utils/furigana.ts`, using the same kuroshiro instance (`to:
  "romaji"`, `mode: "spaced"`).
- `getSongLyrics(songId, clipDurationSec?)` in `server/utils/songLyrics.ts`:
  a cached row is used as is; otherwise it searches, picks, stores, and
  builds the reply. Offline with no cached row and provider failures come back
  as a `status`, never a 5xx, and are not cached, so a later play retries.
- `GET /api/lyrics?songId=<id>&duration=<seconds>` (duration optional, used
  only on the first fetch). 400 for a bad `songId`, 404 for a song that does
  not exist.

## Out of scope

- Any UI, the Lyrics toggle, sync to playback, Hide Info (129b).
- Choosing another version, timing offset edits (129c). `offsetMs` is stored
  and returned now, always 0 until 129c.
- Lyrics for feature 122 catalog requests (no `Song` row).
- Furigana over lyrics, translations, word-level timing.
- Re-fetching a cached "none found" row (129c's "pick another version" is
  the way back).

## Build loop

Build one step at a time, never the whole feature at once.

1. Plan mode lays out the step before any code.
2. The AI implements just that step.
3. It shows the diff (not full files); you read it and understand it.
4. You approve, then choose whether to commit a checkpoint or roll straight on.
   Checkpoints are optional; `/complete` makes the real feature-level commit at the end.

Never accept a step you haven't read. If a diff is too big to review, the step was too big, so split it.

## Build steps

- [x] **Step 1 - `song_lyrics` table** - add `songLyrics` to
  `server/db/schema.ts` and generate the migration with `bun run
  db:generate` (next number `0047`). *Done when:* `bun run dev` boots, the
  migration applies, and `sqlite3 .data/gaq-srs.db '.schema song_lyrics'`
  shows the columns below; deleting a song's card does not touch it, and
  the row cascades only with its `Song`.
- [x] **Step 2 - LRC parser and version picker** - pure functions in
  `server/utils/lyrics.ts`: `parseLrc(text)`, `hasJapanese(text)`,
  `normalizeTitle(text)`, `pickLyricsVersion(candidates, titles,
  clipDurationSec?)`, with `lyrics.test.ts`. *Done when:* `bun run test`
  passes with cases for multi-stamp lines, 2- and 3-digit fractions,
  metadata tags, blank gap lines, unsorted input, malformed stamps ignored,
  no-match titles rejected, instrumental rejected, synced beating plain,
  Japanese beating romaji, closest length winning, and an empty list
  returning null.
- [x] **Step 3 - LRCLIB client** - `server/lib/lrclib.ts`:
  `searchLrclib(trackName, artistName)` returning typed `LrclibRecord[]`,
  and `searchSongLyrics(titles, artistName)` running both title searches and
  merging by id. Add a case to `offlineProviders.test.ts`. *Done when:*
  `lrclib.test.ts` (mocked `fetch`) covers the request URL and headers, a
  non-array or malformed body yielding `[]` for that entry, a network error
  and a 5xx/429 throwing `ProviderUnavailableError`, and the merge; the
  offline test shows no `fetch` call while offline.
- [x] **Step 4 - `getSongLyrics` and the route** - `toRomaji` in
  `furigana.ts`, `server/utils/songLyrics.ts` (cache read, fetch, store,
  build lines), and `server/api/lyrics.get.ts` with a `parseLyricsQuery`
  validator. *Done when:* `songLyrics.test.ts` (in-memory DB, mocked
  client) covers a cache hit making no request, a fresh synced fetch being
  stored, "none found" stored and returned as `none`, offline and provider
  failure returning `offline`/`unavailable` without a row; and against the
  running dev server, `curl 'localhost:3000/api/lyrics?songId=<a real
  song>&duration=90'` returns `status: "synced"` with Japanese and romaji
  lines, a second call returns the same body with no LRCLIB request (cached),
  and `?songId=abc` is a 400.

## Files / areas

- `nuxt-app/server/db/schema.ts`, `nuxt-app/server/db/migrations/0047_*.sql`
  (+ meta snapshot)
- `nuxt-app/server/utils/lyrics.ts` + `lyrics.test.ts` (new, pure)
- `nuxt-app/server/lib/lrclib.ts` + `lrclib.test.ts` (new)
- `nuxt-app/server/lib/offlineProviders.test.ts` (one new case)
- `nuxt-app/server/utils/furigana.ts` (`toRomaji`)
- `nuxt-app/server/utils/songLyrics.ts` + `songLyrics.test.ts` (new)
- `nuxt-app/server/api/lyrics.get.ts` (new)

## Data / contracts

**`song_lyrics` table** (load-bearing for 129b and 129c):

| Column | Type | Notes |
|---|---|---|
| `song_id` | integer PK, FK -> `song.id`, cascade on delete | one row per song |
| `lrclib_id` | integer, nullable | the chosen version; null with no lyrics |
| `synced_lyrics` | text, nullable | raw LRC as LRCLIB sent it |
| `plain_lyrics` | text, nullable | |
| `duration` | real, nullable | that version's length in seconds |
| `offset_ms` | integer, not null, default 0 | 129c's timing shift |
| `fetched_at` | integer timestamp, not null, default now | |

Both text columns null means LRCLIB was checked and had nothing.

**LRCLIB record** (`GET https://lrclib.net/api/search`), only the fields used:

```ts
interface LrclibRecord {
  id: number;
  trackName: string;
  artistName: string;
  duration: number;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
}
```

**`GET /api/lyrics` reply** (load-bearing; 129b renders it, 129c extends it):

```ts
interface LyricsLine {
  timeMs: number | null;      // null for plain lyrics
  japanese: string | null;    // null when the version is romaji only
  romaji: string | null;      // null for a blank gap line, or if romaji conversion failed
}

interface LyricsReply {
  songId: number;
  status: "synced" | "plain" | "none" | "offline" | "unavailable";
  lrclibId: number | null;
  durationSec: number | null;
  offsetMs: number;
  lines: LyricsLine[];        // [] unless status is synced or plain
}
```

Line building: when any line of the chosen version contains kana or kanji,
every line keeps its text in `japanese` and gets `toRomaji(text)` in
`romaji`; otherwise `japanese` is null and `romaji` is the text as sent. A
blank gap line has both null and keeps its `timeMs`, so 129b can clear the
highlight during instrumental breaks.

## Testing

Vitest is on (`bun run test`), so every logic step ships its test:

- Step 2: `lyrics.test.ts` - parser, title matching, and picker (pure).
- Step 3: `lrclib.test.ts` with `vi.fn()` fetch; one offline case.
- Step 4: `songLyrics.test.ts` against an in-memory migrated DB (the
  `offlineProviders.test.ts` setup), with `lrclib.ts` and `toRomaji` mocked;
  `parseLyricsQuery` cases in the same file or beside the route helper.
- Step 1 has no logic: migration applies on boot plus the `.schema` check.
- Final gate: `bun run test` and `bun run build` green.

## Verification (2026-11-29)

- `bun run test`: 221 files, 2930 tests passed.
- Build: passed, built to a scratch folder through `@nuxt/kit` so the running
  party server's `.output` was not replaced.
- Live `GET /api/lyrics` on the dev server: song 1535 (紅蓮華, LiSA) synced,
  39 lines, Japanese and romaji; song 7205 (unravel) picked a 92s TV-size
  version for `duration=90`; a cached repeat answered in 19ms with no
  LRCLIB call; `songId=abc` 400, an unknown id 404.

## Notes for the AI

- Server only. Follow `rtkStories.ts` + `kanjiDefaultStories.ts` (feature
  118) for the shape: lib does the HTTP, a util owns cache and reply, the
  route only validates.
- `toRomaji` must stay in `furigana.ts` so the packaged binary's kuromoji
  loading (see that file's comment) covers it too.
- Kuroshiro's romaji is mechanical; accept it and do not add a second
  romanizer. As built, `tidyRomaji` collapses the triple spaces spaced mode
  makes around an existing space and reattaches punctuation.
- Title match uses `normalizeTitle` (NFKC, lowercase, strip spaces and
  punctuation) and accepts either direction of "contains", since LRCLIB
  names vary ("Gurenge" vs "gurenge", "紅蓮華" vs "紅蓮華 (TV Size)").
- Do not use `/api/get` (exact-duration lookup): clip lengths rarely match
  any version, measured 2026-11-29 (紅蓮華 versions at 60, 123, 238, 330s).
- Never write a row for `offline` or `unavailable`; write one for `none`.
- Insert with `onConflictDoNothing()` so two plays racing the same song
  cannot fail.
- No em dashes; comments only for the why.
