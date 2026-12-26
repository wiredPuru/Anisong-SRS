import { describe, expect, it } from "vitest";
import { parseDifficulties, pickTier } from "./difficultyMix.ts";

describe("parseDifficulties", () => {
  it("keeps ticked amounts and drops zeros", () => {
    expect(parseDifficulties({ medium: 60, easy: 40, hard: 0 }, false)).toEqual({ difficulties: { easy: 40, medium: 60 } });
    expect(parseDifficulties(null, false)).toEqual({ difficulties: null });
  });

  it.each([undefined, "easy", [], {}, { easy: 0 }, { easy: -1 }, { easy: 1.5 }, { easy: 101 }, { easy: "50" }, { random: 50 }])("refuses %j", (value) => {
    expect(parseDifficulties(value, true)).toHaveProperty("error");
  });

  it("allows Very easy only outside the library", () => {
    expect(parseDifficulties({ veryEasy: 50 }, true)).toEqual({ difficulties: { veryEasy: 50 } });
    expect(parseDifficulties({ veryEasy: 50 }, false)).toHaveProperty("error");
  });
});

describe("pickTier", () => {
  it("picks by weight among the tiers that have songs", () => {
    const weights = { easy: 25, medium: 75 };
    expect(pickTier(weights, new Set(["easy", "medium"]), () => 0.24)).toBe("easy");
    expect(pickTier(weights, new Set(["easy", "medium"]), () => 0.26)).toBe("medium");
    expect(pickTier(weights, new Set(["easy", "hard"]), () => 0.9)).toBe("easy");
    expect(pickTier(weights, new Set(["hard"]))).toBeNull();
  });
});
