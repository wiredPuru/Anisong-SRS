import { describe, expect, it } from "vitest";
import { lootHeadline, lootSettings } from "./partyLootHeadline";

const status = { phase: "preparing", wanted: 60, found: 12, carry: 5, seconds: 90, endsAt: null, error: null } as const;
const round = { players: [{ id: 1, name: "Mika", away: false, bag: ["A"] }, { id: 2, name: "Ren", away: false, bag: [] }], left: 11, msLeft: 44_200 };

describe("lootHeadline", () => {
  it("follows the round from finding songs to time's up", () => {
    expect(lootHeadline(status, null)).toBe("Finding songs: 12 of 60");
    expect(lootHeadline({ ...status, phase: "ready" }, round)).toBe("12 mystery cards ready");
    expect(lootHeadline({ ...status, phase: "looting" }, round)).toBe("0:45 left, 1 song collected");
    expect(lootHeadline({ ...status, phase: "over" }, { ...round, msLeft: null })).toBe("Time's up: 1 song collected");
  });

  it("copes before the first answer and with an empty box", () => {
    expect(lootHeadline({ ...status, phase: "looting" }, null)).toContain("0 songs collected");
    expect(lootHeadline({ ...status, phase: "ready", found: 0 }, round)).toBe("No songs");
  });
});

describe("lootSettings", () => {
  it("lists what the round is set to, counting only the towers the songs can fill", () => {
    const numbers = { titles: 60, towers: 3, carry: 5, seconds: 90, bonus: 1 };
    expect(lootSettings(numbers)).toBe("60 songs, 3 towers, 5 per player, 1:30, +1 for your own card");
    expect(lootSettings({ ...numbers, titles: 9, towers: 3, bonus: 0 })).toBe("9 songs, 1 tower, 5 per player, 1:30, no own card bonus");
    expect(lootSettings({ ...numbers, towers: 0 })).toContain("no towers");
  });
});
