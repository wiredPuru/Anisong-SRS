import { describe, expect, it } from "vitest";
import { lootHeadline, lootSettings, quizShareNote, quizShares } from "./partyLootHeadline";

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
    const numbers = { titles: 60, towers: 3, carry: 5, seconds: 90, bonus: 1, quiz: 0 };
    expect(lootSettings(numbers)).toBe("60 songs, 3 towers, 5 per player, 1:30, +1 for your own card");
    expect(lootSettings({ ...numbers, titles: 9, towers: 3, bonus: 0 })).toBe("9 songs, 1 tower, 5 per player, 1:30, no own card bonus");
    expect(lootSettings({ ...numbers, towers: 0, quiz: 30 })).toBe("60 songs, no towers, 5 per player, quiz of 30, 1:30, +1 for your own card");
  });
});

describe("quizShareNote", () => {
  it("says how many songs each player gets in", () => {
    expect(quizShareNote(30, [10, 10, 10, 10, 10])).toBe("30 of 50 songs would play: 6 from each player.");
    expect(quizShareNote(11, [1, 10, 0, 10])).toBe("11 of 21 songs would play: 1 to 5 from each player.");
  });

  it("says everything plays without a limit, or with one nobody reaches", () => {
    expect([quizShareNote(0, [3, 1]), quizShareNote(30, [3, 1]), quizShareNote(4, [3, 1])]).toEqual(Array(3).fill("All 4 songs would play."));
  });

  it("shares as evenly as the bags allow", () => {
    expect(quizShares(7, [1, 5, 5])).toEqual([1, 3, 3]);
    expect(quizShares(0, [2, 0])).toEqual([2, 0]);
    expect(quizShares(60, [5, 5])).toEqual([5, 5]);
  });
});
