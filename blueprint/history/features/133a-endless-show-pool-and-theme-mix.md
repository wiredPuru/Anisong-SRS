# Feature: Endless show pool and theme mix

**From build-plan:** feature 133a (parent 133, Party endless filter pools)
**Status:** verified

## Goal

Party's endless queue obeys the filter window. Outside the library, songs come
from an in-memory pool of shows AniList matched on every show filter, so AniList
score and tag relevance work. In both endless modes, "Mix themes by amount" is a
chance rolled for each song.

## In scope

- **Show pool (outside library):** used whenever a show filter is set (year,
  season, score, format, genres, tags).
  - The difficulty's popularity bands become AniList `popularity` bounds from
    `popularityCutoffs()`. Random has one unbounded band.
  - Each band samples random result pages of 50 shows: 5 pages for one band, 2
    each for several. AniList's `total` and `lastPage` are wrong (it reports
    5000 for a 3400-show result), so the sampler learns the end from empty pages
    and `hasNextPage`. Page 1 is always read first and settles a narrow filter
    in one request; it is left out of a wide pool so the most popular shows do
    not appear in every pool.
  - Every show is re-checked locally with Study's rules: unknown year, score,
    season or format fails an active filter, every included genre and tag is
    needed, tag relevance applies to includes and excludes.
  - One `mal_ids_request` returns the shows' songs with their guess rate; a song
    stays if its show's band and guess rate are a cell of the tier (128b's grid).
- **Drawing:** each song rolls its type by the mix (when set), then a cell of the
  tier at random, then a song. No queued song, no recently used show while
  others remain. A type with no songs left gives way to the others.
- **Refill:** under 20 fresh songs left and unseen pages remain -> another batch
  of pages loads in the background and joins the pool.
- **Filter or difficulty change:** a new pool; a fetch for the old one is dropped.
- **No show filter set:** 128b's picker as today, with the mix applied to it.
- **AniList failing:** 128b's picker for the next minute, with a note naming the
  filters not applied, then AniList is tried again.
- **In-library endless:** the mix is rolled per song.
- **Notes on the host panel:** how many songs match when the pool is complete,
  all matching songs played, and filters not applied (Studio and Anime list
  until 133b). The filter window's hint says the same for outside songs.

## Out of scope

- Studio and Anime list for outside songs (133b).
- A strict pattern such as exactly 7 in every 10; the mix is a chance.
- Saving pools to the database. New game and Study, whose mix already works.

## Build steps

- [x] **Step 1 - Mix draw** - `drawMixed` (grid) and `mix` in `pickEndlessBatch`;
  `listEndlessCandidates` carries the theme type; the store passes the mix for
  in-library batches and rerolls. *Done when:* tests show about 70/30 over many
  draws, fallback when a type runs out, and unchanged results with no mix.
- [x] **Step 2 - Show source** - `partyShowPool.ts` pure parts (band bounds, local
  show check, page sampler) and the AniList page query. *Done when:* tests cover
  unknown values, tag relevance, a one-page result, a three-page result, a wide
  result, and never reading a page twice.
- [x] **Step 3 - Pool and picker** - build, draw, refill, and the AniList fallback,
  wired into `pickCatalogSongs` and the store with the new notes. *Done when:*
  tests cover those paths, and on a scratch party server the screenshot's filters
  (2000-2026, score 65+, TV/OVA, 70/30) queue only matching songs.
- [x] **Step 4 - Host panel** - copy and notes. *Done when:* a browser check shows
  the notes for a narrow filter and a Studio filter, with no console errors.

## Files / areas

- `nuxt-app/server/utils/partyShowPool.ts` (+ test) - new.
- `nuxt-app/server/lib/anilistShows.ts` - new: one page of matching shows.
- `partyCatalogGrid.ts`, `partyCatalogPicker.ts`, `partyCatalogFilters.ts`,
  `partyEndless.ts`, `partySources.ts`, `partyStore.ts`, `partyGame.ts`,
  `server/lib/anisongdb.ts` (guess rate on `AnisongRandomSong`).
- `usePartyHost.ts`, `PartyEndlessPanel.vue`, `PartyEndlessFilters.vue`.

## Data / contracts

`PartyCatalogNote` (server and client copy) gains, load-bearing for 133b:

```ts
/** Songs matching the filters, once every match is known; null while more may exist. */
matching: number | null;
/** Every matching song has been in the queue. */
usedUp: boolean;
```

## Testing

- Vitest for the draw, sampler, show check, pool and fallback.
- Live check on a scratch party server (other ports and data dir), never the
  user's own. `bun run test` and `bun run build` before the last checkpoint.

## Notes for the AI

- AniList allows about 30 requests a minute, and aliased pages in one request
  each count, so a pool must stay near 5 pages.
- With a show pool the 20-page popularity ranking is not needed; do not load it.
- No em dashes; comments only for the non-obvious why.
