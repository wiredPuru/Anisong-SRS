# Feature: Party looting mode - host panel and big screen

**From build-plan:** feature 158c
**Status:** verified

## Goal

The host sets up and runs a looting round from the panel and sees who holds what. The big screen shows the
whole box with everyone in it.

## In scope

- Server views: one for the host (counts and titles), one for the display (no titles, no counts).
- Host window: setup, start, stop, players' bags. Opened from Add songs, More options, Shift+P and a header chip.
- Display: the whole box over the paused game, with the time left.
- The difficulty, popularity and deck pickers become shared parts, used by endless and looting alike.

## Out of scope

- Starting the quiz and the bonus (158d).

## Build loop

One step at a time: build, check, checkpoint.

## Build steps

- [x] **Step 1 - server views** - `GET /api/party/host/loot` and `GET /api/party/display/loot`. *Done when:*
  tests show the display's answer never holds a title or a count, and the host's holds both.
- [x] **Step 2 - shared pickers** - pull the difficulty, popularity and deck pickers out of the endless and New
  game panels. *Done when:* both panels look and work as before in the browser.
- [x] **Step 3 - host window** - *Done when:* a round is set up, opened, started, stopped and closed from the
  panel, bags update live, and the setup is there after a reload.
- [x] **Step 4 - big screen** - *Done when:* 20 players move smoothly on the display, cards disappear as they
  are taken, and the game returns when the box closes.

## Data / contracts

- Host: `{ setup, deck, round: { players: [{ id, name, away, bag: string[] }], left, msLeft } | null }`,
  asked for once a second while a box is open.
- Display: `{ phase, size, msLeft, players: [{ id, name, x, y, away }], cards: [{ id, x, y }] } | null`, five
  times a second. The display state itself only says `loot: PartyLootPhase | null`.

## Unhappy paths

- A failed request keeps the last picture and asks again.
- The saved deck was deleted: the panel says so and asks for another.
- Offline: the online catalog cannot be chosen.

## Testing

- Vitest for the views. Browser evidence for the panel and the display.

## Notes for the AI

- The display is in the room: nothing on it may tell who holds what.
