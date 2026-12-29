# 158f. Looting terrain

**Status:** verified
**Completed:** 2026-12-28

Asked for in chat: the display should show the looting map but not where anyone is, and the box should have terrain such as rivers that can only be crossed on certain bridges.

## Decisions

- Player positions no longer reach the display at all. Cards and towers stay on its map, and a taken card still disappears. Phones still show the players around them.
- Each phone has a small map in the corner with the rivers, the bridges and only its own player, since the display no longer says where anyone is.
- Every box gets a new map: one river in a small box, two that cross in a usual one, three in a big one, with at least two bridges each, plus ponds and rocks to walk around.
- Only maps where every side can be walked to are used. Players, cards, towers and dropped songs are always placed on land that can be reached.
- Walking into a bank slides along it, and walking at the corner of a bridge guides the player onto it. Without that, players stood still beside the rail.
- The phone and the server run the same ground rules, so a step is not taken back. The server refuses a step across water.

- Later the same day, since the maps felt alike: eight layouts (winding, side by side, crossing, corners, fork, lake, island, ponds) and five colour themes (night, meadow, desert, snow, volcano). Not every river crosses another. A new box never has the layout or the theme of the one before.

## Changed

- New `shared/lootTerrain.ts`: map drawing, walking, reachability and routes. Code in `app/` imports it as `#shared/lootTerrain` (Nuxt refuses a relative path), and `vitest.config.ts` knows that alias.
- Server: `partyLootWorld.ts`, `partyLoot.ts` (the map goes to a phone once, by id), `player/loot.post.ts` (`map`).
- Client: `PartyLootTerrain.vue`, `PartyLootStage.vue`, `PartyLootScreen.vue`, `usePartyLootWalk.ts`, `usePartyLootStage.ts` (two updates a second).
- Lab bots find their way over bridges (`findRoute`).
- No migration.

## Checked

Unit tests for drawing, walking, crossing, placing and routes. In Chrome on a separate copy: six bots filled their bags on a map with two rivers, and a phone page crossed a bridge on six new maps with no jumps. Not tried on real phones.
