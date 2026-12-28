# Feature: Party looting mode - box and movement

**From build-plan:** feature 158a
**Status:** verified

## Goal

Everyone's phone drops into one shared box and can walk around in it, seeing the others move. This is
the riskiest part of looting mode, so it comes first and is tried with 20 bots.

## In scope

- Server rules for the box: size, walls, walking speed, where a player lands, who is standing still.
- One phone route that takes a position and answers with what is around that player.
- A coarse looting status in the party state, so phones switch to the box and back.
- The phone's box: it follows your character, with a thumb joystick, arrow keys or WASD.
- Lab: a button that opens and closes the box, and bots that walk.

## Out of scope

- Cards, titles, bags (158b), the host's panel and the display's view (158c), the quiz (158d).

## Build loop

One step at a time: build, check, checkpoint.

## Build steps

- [x] **Step 1 - box rules** - a pure module for the box and walking. *Done when:* tests show a player
  cannot walk faster than allowed or leave the box, a late request still gets its fair distance, and a removed player
  is gone.
- [x] **Step 2 - state and routes** - looting status in the party state, the phone route, and a host
  route to open and close the box. *Done when:* a joined phone's request is answered with its position
  and the others', nothing plays while the box is open, and closing it brings the old screen back.
- [x] **Step 3 - phone screen** - the box on `/party/play`, with joystick and keys. *Done when:* in a
  browser, a drag and an arrow key both move the character, and another player's movement is seen.
- [x] **Step 4 - lab bots** - bots walk; a lab button opens the box. *Done when:* 20 bots walk at once
  and the server still answers a phone quickly (measured).

## Files / areas

- `server/utils/partyLootWorld.ts`, `partyLoot.ts`, `partyGame.ts`, `partyStore.ts`
- `server/api/party/player/loot.post.ts`, `server/api/party/host/loot.post.ts`, `loot-phone.get.ts`
- `app/components/party/PartyLootScreen.vue`, `app/composables/usePartyLootWalk.ts`, `app/utils/partyLootWalk.ts`
- `launcher/partyLab.ts`, `labBot.ts`, `lab.html`

## Data / contracts

- `PartyGameState.loot: PartyLootStatus | null`; phones and the display get only its phase.
- `POST /api/party/player/loot` `{ x?, y? }` answers `{ phase, size, speed, me, players }`.
  A phone sends its own position; the server allows only as far as it could have walked since last time.
- In memory only. No migration.

## Testing

- Vitest for the box rules, the state changes and the client's walking math.
- Browser evidence through the lab on its own port range.

## Notes for the AI

- Positions never go in `PartyGameState`: each commit re-sends every view.
- Online phones have no event stream, so movement must work over plain requests.
