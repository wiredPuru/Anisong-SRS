# Feature: kara.moe fetch, parse and cache

**From build-plan:** feature 131a (parent 131, kara.moe karaoke lyrics)
**Status:** verified
**Branch:** `feature/131a-karamoe-fetch-cache`

## Goal

Make kara.moe the first source for a library song's lyrics on the server, with
LRCLIB (feature 129a) as the fallback. A kara.moe karaoke is matched to the
song, its `.ass` file downloaded once and cached, and `GET /api/lyrics` returns
its lines with per-syllable timing. No UI change: 129b's band and 130's overlay
already show romaji-only lines, and 131b adds the syllable sweep.

## Facts checked at intake (2026-11-29)

- `GET https://kara.moe/api/karas/search?filter=<text>&size=<n>` is public,
  no key. A result (`content[]`) carries `kid`, `titles` (`{ jpn, qro, eng }`),
  `songtypes[].name` (`OP`, `ED`, `IN`, ...), `anilist_ids` (strings),
  `singers[].name`, `duration` (seconds), and `lyrics_infos[]` (`{ default,
  version, filename }`). 紅蓮華: kid `bd6c9fed-...`, OP, AniList `101922`, 91s.
- `GET https://kara.moe/downloads/lyrics/<filename>` serves the `.ass` with no
  login, UTF-8 with a BOM.
- In the file, the raw timing is in `Comment:` lines whose Effect field is
  `karaoke`, text like `{\k36}tsu{\k34}yo{\k108}ku ...` (centiseconds). The
  `Dialogue:` lines are effects generated from a `template` comment, and
  the `-furigana` styles are generated too. 紅蓮華's file is romaji only.
- Licence: ODbL 1.0. No stated policy on third-party downloads, so: on demand
  only, one search plus one download per song, the project `USER_AGENT`.

## In scope

- **Parser** `server/utils/karaokeAss.ts` (pure): read `[Events]` lines; take
  `Comment` lines with Effect `karaoke`; if there are none, take `Dialogue`
  lines with an empty Effect that carry `\k` tags. Each line gives a start and
  end time (`H:MM:SS.cc`) and syllables from `\k`, `\K`, `\kf`, `\ko` tags
  (centiseconds), with other `{...}` override blocks and `\N`/`\n`/`\h`
  turned into text or spaces. A syllable's start is the line start plus the
  durations before it. Zero-length trailing syllables with empty text are
  dropped. Lines sort by start time.
- **To lyrics lines** (pure): each karaoke line becomes a `LyricsLine` with
  `timeMs` = its start, `japanese: null`, `romaji` = its syllables joined and
  trimmed, `syllables` = the timed syllables. Where the next line starts more
  than 2s after a line ends, and after the last line, a gap line (`timeMs` =
  that end, no text) is inserted, so 129b/130 show the "next line" state in
  instrumental breaks the way an LRC blank line does.
- **Client** `server/lib/karamoe.ts`: `searchKaramoe(text)` and
  `downloadKaramoeAss(filename)`. `assertOnline()`, `USER_AGENT`, 10s timeout,
  `ProviderUnavailableError("kara.moe")`, as `lrclib.ts` does. Record mapping
  ignores malformed entries.
- **Matcher** (pure) `pickKaraoke(records, { aniListId, slotType, titles,
  clipDurationSec })`: keep records whose `anilist_ids` holds the song's
  anime's AniList id, whose song types include the slot's type (`OP`/`ED`/
  `IN` from `themeSlotType`), whose title (`qro`, `jpn`, `eng`, or any
  `titles` value) matches the song's romaji or native title by
  `normalizeTitle`, and that have a lyrics file. Then prefer the length
  closest to the clip when given, else kara.moe's order. Never guess by slot
  number: kara.moe's numbering can differ, as AnisongDB's did (60a).
- **Storage**: `song_lyrics` gains `source` (`"lrclib" | "karamoe"`, not null,
  default `"lrclib"`), `karamoe_kid` (text), `karaoke_ass` (text, the raw
  file), and `karamoe_checked_at` (timestamp, nullable). Drizzle migration.
  Existing rows keep LRCLIB and have a null `karamoe_checked_at`.
- **Flow** in `getSongLyrics`:
  - no row: try kara.moe; a match is stored as `source: "karamoe"` (with
    kara.moe's duration, offset 0, `karamoe_checked_at` now); no match stamps
    `karamoe_checked_at` and falls through to today's LRCLIB search.
  - a row with null `karamoe_checked_at` (cached before 131): try kara.moe
    once; a match replaces the row's content and resets the offset to 0 (the
    old shift belonged to the LRCLIB timing); no match only stamps.
  - kara.moe unavailable or offline: use the cached row or LRCLIB as today and
    leave `karamoe_checked_at` null, so a later play tries kara.moe again.
- **Fix's LRCLIB choice** (`chooseLyricsVersion`, 129c): writes `source:
  "lrclib"`, clears the kara.moe columns, and stamps `karamoe_checked_at`, so
  a song the user moved to LRCLIB stays there. This is how a user gets
  Japanese back for a kara.moe song until 131c lists both.
- **Reply**: `LyricsReply` gains `source` and `karamoeKid`; `LyricsLine` gains
  `syllables` (null for LRCLIB lines). The client copies in
  `app/utils/listenLyrics.ts` gain the same fields, in the same order.

## Out of scope

- Any UI: the syllable sweep (131b), kara.moe entries in the Fix list (131c).
- Japanese text for kara.moe songs (decided at intake: romaji only).
- kara.moe media (video), their own track numbering, non-default
  `lyrics_infos` versions, multi-voice styles (all lines are treated as one
  voice; duet colours are not kept).
- A Settings switch for the source order.

## Build loop

Build one step at a time, never the whole feature at once.

1. Plan mode lays out the step before any code.
2. The AI implements just that step.
3. It shows the diff (not full files); you read it and understand it.
4. You approve, then choose whether to commit a checkpoint or roll straight on.
   Checkpoints are optional; `/complete` makes the real feature-level commit at the end.

Never accept a step you haven't read. If a diff is too big to review, the step was too big, so split it.

## Build steps

- [x] **Step 1 - `.ass` parser** - `parseKaraokeAss(text)` and
  `karaokeLyricsLines(lines)` in `server/utils/karaokeAss.ts`, with tests on a
  trimmed copy of 紅蓮華's file saved as a test fixture.
  *Done when:* `bun run test` passes with cases for: the BOM; only `karaoke`
  comments read when present (Dialogue fx and template lines ignored); the
  Dialogue fallback; `\k`/`\kf`/`\K`/`\ko`; syllable start = line start plus
  earlier durations; `{\k0}` empty tail dropped; other override tags stripped;
  `\N` as a space; hour-long timestamps; lines sorted; a gap line after a >2s
  break and after the last line, none for a short break or overlap; an empty
  or malformed file giving `[]`.
- [x] **Step 2 - kara.moe client and matcher** - `server/lib/karamoe.ts`
  (search, download, record mapping) and `pickKaraoke` (pure, in
  `server/utils/karaokeMatch.ts`). *Done when:* tests pass for the mapping
  (a saved search reply as fixture, malformed entries skipped) and the
  matcher (AniList id, OP/ED/IN type, title by romaji or native, a record with
  no lyrics file skipped, closest length wins, none matching gives null).
- [x] **Step 3 - Schema and stored values** - the four `song_lyrics` columns
  and the generated migration; pure helpers for what a kara.moe pick, an
  LRCLIB pick, and a "kara.moe checked, nothing" stamp write
  (`karaokeStoredValues`, `storedValues` extended), and `replyFromRow`
  building kara.moe rows from the stored `.ass`. Reply and line types gain
  `source`, `karamoeKid`, `syllables`, mirrored in `app/utils/listenLyrics.ts`.
  *Done when:* the migration applies on dev server boot; tests cover the
  stored-value helpers; `GET /api/lyrics?songId=1535` still returns the cached
  LRCLIB lines, now with `source: "lrclib"` and `syllables: null`.
- [x] **Step 4 - kara.moe first** - the `getSongLyrics` flow above and Fix's
  LRCLIB choice stamping. *Done when:* on the dev server, `GET
  /api/lyrics?songId=1535` returns `source: "karamoe"`, romaji lines with
  syllables (first line starting at 1160ms, "tsu" 360ms long), offset 0; a
  second call is answered from the cache with no kara.moe request; a song with
  no kara.moe match keeps LRCLIB and has `karamoe_checked_at` set; with
  kara.moe made unreachable (mocked) a song falls back to LRCLIB and
  `karamoe_checked_at` stays null; choosing an LRCLIB version through `PUT
  /api/lyrics` gives `source: "lrclib"` and a later `GET` stays LRCLIB;
  Listen's band and overlay show 紅蓮華's kara.moe romaji (screenshot).

## Files / areas

- `nuxt-app/server/utils/karaokeAss.ts` + test + fixture (new)
- `nuxt-app/server/lib/karamoe.ts` (new), `nuxt-app/server/utils/karaokeMatch.ts` + test (new)
- `nuxt-app/server/db/schema.ts`, `nuxt-app/server/db/migrations/` (new migration)
- `nuxt-app/server/utils/songLyrics.ts` (+ tests for the new pure helpers)
- `nuxt-app/server/utils/lyrics.ts` (`LyricsLine.syllables`)
- `nuxt-app/app/utils/listenLyrics.ts` (client type copies only)

## Data / contracts

Load-bearing for 131b and 131c:

```ts
export interface LyricSyllable {
  text: string;       // may end in a space; joined syllables = the line's romaji
  startMs: number;    // song time, before the user offset
  durationMs: number;
}

export interface LyricsLine {
  timeMs: number | null;
  japanese: string | null;
  romaji: string | null;
  syllables: LyricSyllable[] | null; // null for LRCLIB and gap lines
}

export type LyricsSource = "lrclib" | "karamoe";

export interface LyricsReply {
  songId: number;
  status: "synced" | "plain" | "none" | "offline" | "unavailable";
  source: LyricsSource;
  lrclibId: number | null;
  karamoeKid: string | null;
  durationSec: number | null;
  offsetMs: number;
  lines: LyricsLine[];
}
```

A kara.moe reply is always `status: "synced"`. `song_lyrics` columns:
`source` text not null default `'lrclib'`, `karamoe_kid` text,
`karaoke_ass` text, `karamoe_checked_at` integer timestamp.

## Testing

Vitest is on. Steps 1-3 ship tests for the parser, gap insertion, record
mapping, matcher, and stored-value helpers, with fixtures saved from the live
replies checked at intake. Step 4 is integration: dev server `GET` calls,
`sqlite3` reads of `song_lyrics`, one mocked kara.moe outage, and a Listen
screenshot, plus `bun run test` and the build to a scratch output dir.

## Notes for the AI

- Server only. Call kara.moe only from `server/lib/karamoe.ts`; never from the
  browser.
- Follow `lrclib.ts` exactly for timeouts, offline mode and errors; a kara.moe
  failure must never stop LRCLIB from answering.
- The kara.moe search can return many results; request a modest `size` (20)
  and search with the romaji title, then the native title when it differs,
  merged by `kid`.
- Keep the offset semantics unchanged: `timeMs + offsetMs`, syllable starts
  shift by the same offset in 131b.
- No em dashes; comments only for the why.

## As built

- Built and verified 2026-11-29 on `feature/131a-karamoe-fetch-cache`.
- `pickKaraoke` compares titles with `foldTitle` (`server/utils/karaokeMatch.ts`):
  `normalizeTitle` plus Latin accents stripped (U+0300-036F only, kana voicing
  kept) and `ou`/`uu` folded, since kara.moe writes "Tanjirô" where AnisongDB
  writes "Tanjirou". A version-suffixed kara.moe title ("irony ~ Ep. 12 Vers.")
  does not match the plain one, so that song stays on LRCLIB.
- Every syllable with empty text is dropped, not only zero-length ones (紅蓮華
  ends lines with a 68cs empty `{\k68}`); its duration still advances the clock.
- `searchKaramoeTitles` searches each distinct title (size 20) and merges by
  `kid`; `downloadKaramoeAss` refuses nothing but a 404 (null) and only fetches
  filenames matching `[\w.-]+\.ass`.
- A kara.moe file that downloads but parses to no lines counts as no match.
- Evidence: `bun run test` (3024 passed), `bun run build`; live `GET
  /api/lyrics?songId=1535` gave `source: "karamoe"`, first line 1160ms, "tsu"
  360ms, offset 0, cached reply in 19ms; song 80 stayed LRCLIB and was stamped;
  `PUT /api/lyrics` moved 1535 to LRCLIB and a later GET stayed there (1535 was
  then restored to kara.moe by clearing its stamp); Listen band and on-video
  overlay screenshots showed the kara.moe romaji with no console errors.
