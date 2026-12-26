# Feature: Party library browser - tick several and filter

**From build-plan:** feature 134b (parent 134, Party library browser)
**Status:** verified

## Goal

In Browse library, the host can tick any mix of songs, artists, anime and decks
and add them together, and narrow every list with the Study filters.

## In scope

- A checkbox on each row. Ticks survive searching, switching tabs, opening a row
  and closing the pop-up. A bar shows how many are ticked with Clear, Cue next
  and Add selected; adding clears the ticks.
- The server turns ticked artists, anime and decks into songs, in tick order,
  each song once.
- A Filters button with a count opens the Study filters window. Lists, counts,
  Add all and ticked artists, anime and decks follow the filters; a song ticked
  by itself is added even if a later filter hides it.
- Filters last until the page reloads and are separate from Study's and New
  game's.

## Out of scope

- A "tick all" control, and ticks or filters kept across a reload.

## Build steps

- [x] **Step 1 - Server** - `filters` on the library list, and `POST
  /api/party/host/library/pick`. *Done when:* tests cover filtered lists and
  counts, mixed picks in order without repeats, the 2000-song cap, and bad input.
- [x] **Step 2 - Ticks and filters in the pop-up.** *Done when:* on a scratch
  party server, ticks from three tabs add in one go; filtered counts equal what
  Add all queues; Escape closes only the filter window; it fits a phone.

## Data / contracts

```ts
interface LibraryPick { type: "artist" | "anime" | "created" | "song"; id: number }
// POST /api/party/host/library/pick { picks: LibraryPick[] (1-500), filters?: string }
// -> { cardIds: number[]; total: number }   cardIds capped at PARTY_LOAD_MAX
```

## Testing

- Vitest for the server code.
- Browser check on a scratch party server, `bun run test`, and a build.

## Notes for the AI

- `StudyFiltersModal` and `PartyHostDialog` both close on Escape from window.
- No em dashes; comments only for the non-obvious why.

## Result

- Browser run on a scratch party server: an artist, an anime and a song ticked on
  three tabs added 97 songs in one go; with Openings on, Yui Horie's 33 songs matched
  both Add all and Add selected, all openings; Escape closed only the filter window;
  a failed add kept the ticks; no sideways overflow at 390px.
- `bun run test`: 1637 + 1476 passed in two shards. Build passed.
