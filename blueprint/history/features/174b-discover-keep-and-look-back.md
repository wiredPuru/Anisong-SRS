# Feature: Discover - keep, hide and look back

**From build-plan:** feature 174b
**Status:** verified
**Completed:** 2026-12-30

## Goal

Discover plays songs that are gone once they pass. This adds the three things a
listener wants to do with one: put it in the library, never hear it again, or
find it after it went by.

## In scope

- **Add to library** under the player, for Discover's songs: makes the card the
  way Search songs does, and puts it in a deck when one is picked. The picked
  deck (none, a created deck, or a new one by name) is remembered.
- **Not interested**: saves the song as unwanted and moves on. It never plays in
  Discover again, in that show or another. Undo is offered straight away, and
  the button on that song also takes it back.
- **Recently played**: a window with the songs played, newest first, kept between
  visits, and a second list of everything marked Not interested. Each song has
  Play again, Add to library, and Not interested or Take back.
- The song playing now is listed without its name while its info is hidden.

## Out of scope

- A Study schedule for the added song beyond the usual rule: it comes up in Study
  when its show, artist or deck is in My decks.
- Hotkeys for the new buttons, and exporting or searching the list.
- Songs in the library: nothing here deletes a card or changes a schedule.

## Build loop

One step at a time: build it, show the diff, get approval, then an optional
checkpoint commit. `/complete` makes the feature commit.

## Build steps

- [x] **Step 1 - Server** - the `discover_dismissed` table (migration `0071`), the
  history and dismiss routes, dismissed songs left out of every pick, and an
  import that refuses to replace a different song. *Done when:* tests cover a
  dismissed song staying out (in another show too) and coming back once taken
  back, the history's order and flags, malformed bodies, and an import into a
  slot another library song holds being refused with that song unchanged.
- [x] **Step 2 - Add and Not interested** - `useDiscoverKeep` and the bar under the
  player. *Done when:* tests cover adding with no deck, a deck and a new deck, a
  deck that is gone, a failed add, a double click, and a failed dismiss staying
  on the song; in the browser both buttons work and the deck stays picked after a
  reload.
- [x] **Step 3 - Recently played** - the window and its header button. *Done when:*
  in the browser it lists played songs newest first after a reload, hides the
  current name while info is hidden, plays a song again, takes back a dismissed
  one, and works while offline (except Play again and Add) and at phone width.

## States

| When | What Listen shows |
|---|---|
| Added | "In library", or "Add to deck" once another deck is picked |
| Card added, deck failed | Says the song is in the library, and why the deck part failed |
| Slot held by another library song | That it can't be added, without naming the show |
| Themes only refuses it | The existing Themes only message |
| Not interested fails to save | The error; the song keeps playing |
| List empty / loading / failed | A line saying so; Retry on failure |

## Files / areas

- `server/db/schema.ts`, migration `0071_discover_dismissed`
- `server/utils/discover.ts`, `discoverRules.ts`, `discoverHistory.ts`,
  `themeHistoryPick.ts` (export `slotTakenBy`), `server/api/lookup/song-import.post.ts`
- `server/api/listen/discover/history.get.ts`, `dismiss.post.ts` (new)
- `app/composables/useDiscoverKeep.ts`, `app/components/listen/ListenDiscoverBar.vue`,
  `ListenDiscoverHistory.vue` (new); `DeckTargetPicker.vue`, `app/pages/listen/index.vue`

## Data / contracts

```ts
// discover_dismissed: { id, annSongId /* unique */, song: DiscoverSong, dismissedAt }
interface DiscoverHistorySong { song: DiscoverSong; inLibrary: boolean; dismissed: boolean }
```

- `GET /api/listen/discover/history` -> `{ played, dismissed }`, both
  `DiscoverHistorySong[]`, newest first. Works offline.
- `POST /api/listen/discover/dismiss` `{ song, dismissed }` -> `{ ok: true }`.
- `POST /api/lookup/song-import` takes an optional `keepExisting: true`: `409` when
  a different library song holds the slot. Other callers are unchanged.
- Browser: `localStorage` `gaqSrs:discoverDeck`, a deck id.

## Testing

- `bun run test` covers steps 1 and 2 as listed; the bar and window ride on the
  browser and the build.
- Regression: Search songs still adds and downloads, and Browse by filters' deck
  picker still works.

## Notes for the AI

- The two providers number slots differently, so a new song often lands on a slot
  the library already uses. `upsertSong` would overwrite that card's title.
- Do not swap the playing entry for the new card: a changed card id restarts the
  clip. Track added songs beside the queue.
- Add the card first, then create the deck, so a failed add leaves no empty deck.
- `DeckTargetPicker` only loads the first 25 decks; load them all, and fall back to
  No deck when the remembered one is gone.

## Verification

- 3,941 unit tests and the production build pass.
- Headless Chrome on a copy of the library: adding with no deck, then to a new
  deck, with the clip playing on; Not interested moving on, Undo, and taking a
  song back; the list hiding the current name and ignoring hotkeys behind it; Play
  again; the deck still picked after a reload, and No deck when it was deleted;
  offline; and a phone-sized window.
- A song import into a slot another card holds answered 409 and left that card's
  song as it was.
- Browse by filters still offers its deck picker, and a deck in Listen shows none
  of the new controls.
