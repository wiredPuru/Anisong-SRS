import { describe, expect, it } from "vitest";
import { freePopSlot, POP_SLOTS, popSlotCell } from "./partyPopSlots";

describe("party pop slots", () => {
  it("gives every slot its own cell", () => {
    const cells = Array.from({ length: POP_SLOTS }, (_, slot) => JSON.stringify(popSlotCell(slot)));
    expect(new Set(cells).size).toBe(POP_SLOTS);
  });

  it("gives a full scoreboard different slots, from any starting point", () => {
    for (const start of [0, 7, 19]) {
      const taken: number[] = [];
      for (let i = 0; i < POP_SLOTS; i += 1) taken.push(freePopSlot(taken, start + i));
      expect(new Set(taken).size).toBe(POP_SLOTS);
    }
  });

  it("skips a slot still on screen and copes when all are taken", () => {
    expect(freePopSlot([3, 4], 3)).toBe(5);
    expect(freePopSlot([19], 19)).toBe(0);
    expect(freePopSlot(Array.from({ length: POP_SLOTS }, (_, i) => i), 22)).toBe(2);
  });
});
