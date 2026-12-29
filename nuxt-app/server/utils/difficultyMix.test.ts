import { describe, expect, it } from "vitest";
import { parseDifficulties } from "./difficultyMix.ts";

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
