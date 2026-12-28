# 158e. Looting towers

**Status:** verified
**Completed:** 2026-12-28

Asked for in chat: places on the looting map holding several anime, where a player chooses from five songs instead of the usual one.

## Decisions

- A player takes one song at a time. The others stay for anyone, and a player may take more than one while their bag has room.
- Tower songs are part of "Songs on the map", so towers do not add songs. The map keeps the size its song count gives it.
- The host sets the number (0 to 40, 3 by default). Only as many are built as the songs can fill.
- All five titles show within reach, as with a single card. The number on a tower is how many songs are left, and an empty one disappears.
- A song taken while someone is choosing keeps its row, marked "Taken", so the rows do not move under a thumb. It never says by whom.
- A dropped song lies on its own beside the player.

## Changed

- Server: `partyLootWorld.ts` (`TOWER_SONGS`, `LootCard.tower`, `scatterCards`), `partyLootSetup.ts` (`towers`; a setup saved earlier gets the default), `partyLoot.ts`.
- Client: `PartyLootTower.vue`, `PartyLootScreen.vue`, `PartyLootStage.vue`, `PartyLootPanel.vue`, `usePartyLootWalk.ts`, `groupTowers` in `partyLootWalk.ts`.
- No migration.

## Checked

Unit tests for placing, filling, taking and dropping. A lab round with one phone and five bots: six towers of five, picked by tap and by key, a full bag swap, no page errors. Not tried on real phones.
