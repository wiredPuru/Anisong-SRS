import { describe, expect, it } from "vitest";
import { dryTiersNote, forLibrary, parseAmount, tierShare, toggleTier } from "./endlessDifficulties.ts";

describe("toggleTier", () => {
  it("starts a second difficulty even", () => {
    expect(toggleTier({ medium: 50 }, "easy")).toEqual({ medium: 50, easy: 50 });
    expect(toggleTier({ medium: 80, easy: 20 }, "hard")).toEqual({ medium: 80, easy: 20, hard: 50 });
  });
  it("unticks, but never the last one", () => {
    expect(toggleTier({ medium: 80, easy: 20 }, "medium")).toEqual({ easy: 20 });
    expect(toggleTier({ easy: 20 }, "easy")).toEqual({ easy: 20 });
  });
  it("leaves Random for a single difficulty", () => {
    expect(toggleTier(null, "hard")).toEqual({ hard: 50 });
  });
});

it("shares are amounts out of the total", () => {
  const mix = { easy: 20, medium: 60, hard: 20 };
  expect([tierShare(mix, "easy"), tierShare(mix, "medium"), tierShare(mix, "veryEasy"), tierShare(null, "easy")]).toEqual([20, 60, 0, 0]);
});

it("accepts whole amounts from 1 to 100", () => {
  expect(["1", "100", "0", "101", "2.5", "", "abc"].map(parseAmount)).toEqual([1, 100, null, null, null, null, null]);
});

it("drops Very easy for the library, falling back to Easy", () => {
  expect(forLibrary({ veryEasy: 40, hard: 10 })).toEqual({ hard: 10 });
  expect(forLibrary({ veryEasy: 40 })).toEqual({ easy: 40 });
  expect(forLibrary(null)).toBeNull();
});

it("names dry difficulties", () => {
  expect(dryTiersNote([], { easy: 1 })).toBeNull();
  expect(dryTiersNote(["hard"], { easy: 50, hard: 50 })).toBe("No Hard songs left to add, so the other difficulties fill in.");
  expect(dryTiersNote(["easy", "hard"], { easy: 50, hard: 50 })).toBe("No Easy or Hard songs left to add.");
});
