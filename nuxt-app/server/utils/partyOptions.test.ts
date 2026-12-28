import { describe, expect, it } from "vitest";
import { DEFAULT_PARTY_OPTIONS, parsePartyOptions, upgradeSavedOptions } from "./partyOptions.ts";

const base = DEFAULT_PARTY_OPTIONS;

describe("parsePartyOptions", () => {
  it("keeps valid options and clamps numbers into range", () => {
    expect(parsePartyOptions(base)).toEqual(base);
    const wild = { ...base, rulesSize: 5, songPart: { enabled: true, seconds: 1 }, bubbles: { speed: 9999, size: 1, count: 80.4, pulse: -5 }, buzzLock: { mode: "time", seconds: 0 } };
    expect(parsePartyOptions(wild)).toMatchObject({ rulesSize: 40, songPart: { enabled: true, seconds: 5 }, bubbles: { speed: 400, size: 50, count: 80, pulse: 0 }, buzzLock: { mode: "time", seconds: 1 } });
  });

  it("refuses wrong types and unknown choices", () => {
    const levels = base.autoEffects.levels;
    for (const bad of [
      null,
      { ...base, songArtistColors: 1 },
      { ...base, rulesSize: "small" },
      { ...base, randomBubbles: "yes" },
      { ...base, songPart: { enabled: true } },
      { ...base, songPart: { enabled: 1, seconds: 30 } },
      { ...base, bubbles: { ...base.bubbles, size: "big" } },
      { ...base, buzzLock: { mode: "ever", seconds: 5 } },
      { ...base, buzzLock: { mode: "time", seconds: Number.NaN } },
      { ...base, autoEffects: { enabled: true, levels: { ...levels, easy: "explode" } } },
      { ...base, autoEffects: { enabled: true } },
    ]) expect(parsePartyOptions(bad)).toHaveProperty("error");
  });
});

describe("upgradeSavedOptions", () => {
  it("fills in settings added after the options were saved", () => {
    const old = { songArtistColors: true, bubbles: { speed: 200 }, autoEffects: { enabled: true, levels: { hard: "blur" } } };
    expect(parsePartyOptions(upgradeSavedOptions(old))).toEqual({
      ...base,
      songArtistColors: true,
      bubbles: { ...base.bubbles, speed: 200 },
      autoEffects: { enabled: true, levels: { ...base.autoEffects.levels, hard: "blur" } },
    });
    expect(parsePartyOptions(upgradeSavedOptions(null))).toHaveProperty("error");
  });
});
