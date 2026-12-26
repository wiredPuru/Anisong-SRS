# Feature: Studio and anime list for outside endless songs

**From build-plan:** feature 133b (parent 133, Party endless filter pools)
**Status:** verified

## Goal

The last two filters, Studio and Anime list, apply to endless songs from outside
the library, using the user's whole list rather than only its library shows.

## In scope

- Both filters turn into a set of show ids that narrows 133a's AniList page
  query, so every other filter, the tier and the mix keep working unchanged.
  - **Studio:** the shows AniList files under any picked studio as main studio.
  - **Anime list:** the full Completed list, fetched again on the server by the
    saved site and username. AniList lists use `id_in`; MyAnimeList lists use
    `idMal_in`, so no id mapping is needed.
  - Both set: a show must be in both.
- An empty set (empty list, studio AniList does not know) is "no match", with no
  AniList page request.
- A list or studio lookup that fails uses 133a's fallback: the old picker for a
  minute, with the filters it skips named on the host panel.
- The pool waits out another request's AniList recovery probe (found while testing:
  a parallel band load was turned away and cost an extra minute of fallback) and
  leaves AniList alone for as long as it asks.
- Host panel and filter window no longer say these two are not applied.

## Out of scope

- Studio suggestions beyond the library's own studios in the filter window.
- Other list statuses than Completed.

## Build steps

- [x] **Step 1 - Show ids** - `anilistStudios.ts`, `partyShowIds.ts`, and ids on
  `fetchShowPage`. *Done when:* tests cover a studio over several requests, an
  inexact name, list plus studio for both sites, empty sets, and a retry after a
  failed lookup.
- [x] **Step 2 - Wire and copy** - the pool uses the ids, notes and copy updated.
  *Done when:* on a scratch party server a studio filter queues only that
  studio's shows, a list filter only shows from the list (with shows the library
  lacks), and the host panel shows no "Not applied".

## Files / areas

- `nuxt-app/server/lib/anilistStudios.ts`, `nuxt-app/server/utils/partyShowIds.ts`
  (+ tests) - new.
- `anilistShows.ts`, `partyShowPool.ts`, `partyCatalogPicker.ts`,
  `partyCatalogFilters.ts`, `partyStore.ts`, `PartyEndlessPanel.vue`,
  `PartyEndlessFilters.vue`.

## Data / contracts

```ts
/** Shows the filters narrow to, by either id; null leaves that id open. */
interface ShowIds { aniListIds: number[] | null; malIds: number[] | null }
```

## Testing

- Vitest for the parsing, id resolution and picker wiring.
- Live check on a scratch party server, then `bun run test` and a build.

## Notes for the AI

- AniList gives 25 studio shows per page and at most 8 aliased pages per request;
  such a request counts once against the rate limit. 5000 ids fit in one query.
- No em dashes; comments only for the non-obvious why.

## Result

- Studio: 50 of 50 sampled Shaft songs and 15 of 15 Kyoto Animation songs were
  from the studio. AniList list: 15 of 15 on the list, 11 not in the library.
  MyAnimeList list: 10 of 10 on the list.
- Host panel shows only the match count when both filters apply.
- `bun run test`: 1637 + 1460 passed in two shards. Build passed.
