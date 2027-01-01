import { describe, expect, it } from "vitest";
import { AUTO_EFFECTS, AUTO_LEVELS, BUBBLE_RANGES, BUZZ_LOCK_RANGE as SERVER_LOCK_RANGE, DEFAULT_PARTY_OPTIONS } from "../../server/utils/partyOptions";
import { AUTO_EFFECT_CHOICES, AUTO_LEVEL_ROWS, BUBBLE_SLIDERS, BUZZ_LOCK_RANGE, DEFAULT_BUBBLES, slotWithOverall, versionCountLabel } from "./partyOptions";

describe("the host's copy of the options", () => {
  it("offers exactly what the server accepts", () => {
    expect(Object.fromEntries(BUBBLE_SLIDERS.map(({ id, min, max }) => [id, { min, max }]))).toEqual(BUBBLE_RANGES);
    expect(AUTO_LEVEL_ROWS.map(({ id }) => id)).toEqual(AUTO_LEVELS);
    expect(AUTO_EFFECT_CHOICES.map(({ id }) => id)).toEqual(AUTO_EFFECTS);
    expect(BUZZ_LOCK_RANGE).toEqual(SERVER_LOCK_RANGE);
    expect(DEFAULT_BUBBLES).toEqual(DEFAULT_PARTY_OPTIONS.bubbles);
  });
});

describe("theme note labels", () => {
  it("adds the overall number and counts versions only when there is something to say", () => {
    const overall = [2, 3, 4, 11, 12, 21].map((number) => slotWithOverall("OP1", { overall: number, versions: 1 }));
    expect(overall).toEqual(["2nd", "3rd", "4th", "11th", "12th", "21st"].map((place) => `OP1 · ${place} overall`));
    expect(slotWithOverall("OP1", { overall: null, versions: 2 })).toBe("OP1");
    expect(slotWithOverall("OP1", null)).toBe("OP1");
    expect(versionCountLabel({ overall: 15, versions: 1 })).toBeNull();
    expect(versionCountLabel({ overall: null, versions: 3 })).toBe("3 versions");
    expect(versionCountLabel(null)).toBeNull();
  });
});
