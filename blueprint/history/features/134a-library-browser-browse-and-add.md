# Feature: Party library browser - browse and add

**From build-plan:** feature 134a (parent 134, Party library browser)
**Status:** verified

## Goal

The party host can look through the whole library, as in the main app, and add
songs from it to the running queue.

## In scope

- A "Browse library" button in Add songs opens a large pop-up with four tabs:
  Artists, Anime, Decks, Songs. Each has a search box and loads more on scroll.
- Opening an artist, anime or deck lists its songs with a Back button; that list
  has its own search. Going back keeps the tab's search, rows and scroll.
- Each row has Cue next and Add (Add all for an artist, anime or deck). Rows say
  "Playing now", "In queue" and Downloaded, like the existing Add songs search.
- Loading, empty, no-match and failed states, the last with Try again.
- The add logic moves out of `PartyQueueSearch` into a composable both use.

## Out of scope

- Checkboxes and the Study filters (134b).
- Songs outside the library, editing cards or decks, and deck pictures (decks
  show a letter tile).

## Build steps

- [x] **Step 1 - Library list on the server** - `partyLibrary.ts`, `POST
  /api/party/host/library`, and a host-door cover route. *Done when:* tests cover
  each view, search, paging, songs inside a group, card counts, and bad input.
- [x] **Step 2 - Shared add logic** - `usePartyQueueAdd`, used by
  `PartyQueueSearch` with no behaviour change. *Done when:* the existing search
  still cues and adds with the same notes.
- [x] **Step 3 - The pop-up** - `PartyLibraryBrowser.vue` and its button. *Done
  when:* on a scratch party server each tab lists and searches, scrolling loads
  more, opening an artist and adding one song and the whole artist changes the
  queue, Back restores the list, and it fits a phone.

## Data / contracts

```ts
// POST /api/party/host/library, load-bearing for 134b
type LibraryView = "artist" | "anime" | "created" | "songs";
interface LibraryQuery { view: LibraryView; group: { type: "artist" | "anime" | "created"; id: number } | null; q: string; page: number }
interface LibraryGroupRow { id: number; label: string; sublabel: string | null; coverUrl: string | null; cardCount: number }
interface LibrarySongRow { cardId: number; animeTitle: string; songTitle: string; artistName: string; themeSlot: string; downloaded: boolean; coverUrl: string | null }
interface LibraryPage { groups: LibraryGroupRow[]; songs: LibrarySongRow[]; total: number; hasMore: boolean }
```

`group` is only read with `view: "songs"`. A group's `cardCount` counts exactly
what its Add all queues.

## Testing

- Vitest with an in-memory database for the query code and parser.
- Browser check on a scratch party server, `bun run test`, and a build.

## Notes for the AI

- POST because 134b's filters can carry thousands of list ids.
- No paths, clip URLs or schedule leave the host door.
- Keys pressed in the pop-up must not play, pause or skip the game.
- No em dashes; comments only for the non-obvious why.

## Result

- Browser run on a scratch party server: 1007 artists, 982 anime, 17 decks and 3059
  songs list and search; scrolling loaded 150 rows; opening Yui Horie, adding one
  song and then all 94 changed the queue; Back kept the search; Space on a button
  did not play the game; a failed load offered Try again; no sideways overflow at 390px.
- The button sits in the Add songs header, so it stays visible while the panel is folded.
- `bun run test`: 1637 + 1470 passed in two shards. Build passed.
