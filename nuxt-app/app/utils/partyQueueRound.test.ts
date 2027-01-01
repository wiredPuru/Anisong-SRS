import { expect, it } from "vitest";
import { roundTag } from "./partyQueueRound";

it("names a special round and whose card it is", () => {
  expect(roundTag({ specialRound: "team", lootOwner: null })).toBe("Team round");
  expect(roundTag({ specialRound: "loot", lootOwner: "Mika" })).toBe("Loot round · Mika's card");
  expect(roundTag({ specialRound: "loot", lootOwner: null })).toBe("Loot round");
  expect(roundTag({ specialRound: null, lootOwner: null })).toBeNull();
});
