# Fix: Listen search anime-title matches and Download

**Type:** Fix
**Status:** verified

## The problem

Listen's Search songs popup (feature 122, `ListenSongSearch.vue`) finds library
songs by anime title, because `/api/cards` matches song, artist and anime. The
Online catalog group only searches AnisongDB by song name
(`/api/lookup/song-search` -> `searchSongEntries` -> `searchSongs`), so typing a
show's name (for example "Claymore") lists nothing online even though
AnisongDB has both of its themes.

Results also offer only Play now and Play next. There is no way to keep a song
found there: a library song that is still remote-only cannot be downloaded from
the popup, and a catalog song cannot be saved at all.

## The fix

- `searchSongsByAnime` in `server/lib/anisongdb.ts`: `search_request` with
  `anime_search_filter` (partial match, same OP/ED/insert `filters` as the song
  search), ranked by `relevance` on the anime title, then AniList id, then
  openings before endings (`compareSlots`), capped at 30.
- `searchSongEntries` (`server/utils/songSource.ts`) takes an optional
  `includeAnime`; when set it runs the song-name and anime-title searches in
  parallel, song-name matches first, deduped by `annSongId`. The AnimeThemes
  outage fallback stays song-name only.
- `/api/lookup/song-search` reads `anime=1` into `includeAnime`; only
  `useListenSongSearch` sends it.
- The popup's label and placeholder say "Song or anime title" / "Find a song or
  show to play".

Download, added beside Play now / Play next on every result row:

- **Library row:** downloads the card's clip through the existing
  `useCardDownloads` / `POST /api/cards/download` path, with its progress bar
  and error text inline on the row.
- **Catalog row:** adds the song to the library first (`POST
  /api/lookup/song-import`, the same call `/cards`' Song group makes, which
  returns the existing card instead of erroring), then downloads it. The row
  then shows as a library song. This is the one place a Listen catalog
  request creates a card, and only on an explicit Download click; Play now and
  Play next still create nothing (feature 122).
- **Which file:** video when Playback mode is Auto and a video source exists,
  otherwise audio, the same resolution feature 59's Auto Download uses.
- **Hidden when:** no default download folder is set, the card already has a
  local file of that kind, the clip is blocked by Clip source, or (catalog
  rows) offline mode is on. Already downloaded shows "Downloaded".
- A clip that is currently queued or playing keeps playing from its current
  source; the download only affects later plays.

Must not break: `/cards`' Song add-candidate group and the party host's
catalog search, which keep song-name-only results (they do not send `anime=1`
or call `searchSongsByAnime`). Clip source filtering still applies to every
result.

Note: this change was first written directly in the working tree on `master`
during chat. `/implement` should carry those uncommitted edits onto the fix
branch and review them as the step's diff rather than rewriting them.

## Build steps

- [x] **1. Anime-title matches in Listen's online catalog search** - the four
  changes above, with tests: an `anisongdb.test.ts` case for the request body
  and ordering, and `songSource.test.ts` cases for "not called unless asked"
  and "song matches first, deduped".
  - Done when: `bun run test` is green and
    `GET /api/lookup/song-search?q=Claymore&anime=1` returns Claymore's OP1 and
    ED1, while the same request without `anime=1` does not call the anime
    search.
- [x] **2. Download on search results** - the Download button, its visibility
  rules and progress, and the catalog add-then-download path. Any pure
  visibility/kind logic goes in `app/utils/listenRequests.ts` with a test.
  - Done when: in the browser, Download on a remote-only library song saves
    the file and the row shows Downloaded; Download on a catalog song creates
    one card (a second click or a re-search shows it under My library, not a
    duplicate) with a local file; the button is absent with no default
    download folder.

## Verify

1. `bun run dev`, open `/listen`, open Search songs.
2. Type "Claymore": Online catalog lists Raison d'être (OP1) and Danzai no Hana
   (ED1); Play now and Play next work on them.
3. Type a song name (for example "Gurenge"): results are as before, song match
   first.
4. Click Download on a catalog result: progress shows, then Downloaded; the
   song now appears on `/cards` with a local file.
5. Click Download on a remote-only library result: same, no new card.
6. Clear the default download folder in Settings: no Download buttons.
7. On `/cards`, search "Claymore": the Song group is unchanged (song-name
   matches only).
