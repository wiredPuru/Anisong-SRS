import { describe, expect, it } from "vitest";
import { insidePart, parsePartSeconds, playedFraction, songPart } from "./partySongPart";

describe("a random part of a song", () => {
  it("always fits the whole part inside the song", () => {
    expect(songPart(90, 30, 0)).toEqual({ start: 0, end: 30 });
    expect(songPart(90, 30, 0.5)).toEqual({ start: 30, end: 60 });
    expect(songPart(90, 30, 1)).toEqual({ start: 60, end: 90 });
  });

  it("plays the whole song when it is off, too short, or of unknown length", () => {
    expect(songPart(90, null, 0.5)).toBeNull();
    expect(songPart(30, 30, 0.5)).toBeNull();
    expect(songPart(Number.NaN, 30, 0.5)).toBeNull();
    expect(songPart(Infinity, 30, 0.5)).toBeNull();
  });

  it("knows a jump out of the part", () => {
    const part = { start: 30, end: 60 };
    expect([29.9, 30, 57, 60].map((seconds) => insidePart(part, seconds))).toEqual([false, true, true, false]);
  });

  it("reads the typed seconds", () => {
    const range = { min: 5, max: 300 };
    expect(["30", " 12 ", "1", "999", "", "1.5", "abc"].map((text) => parsePartSeconds(text, range))).toEqual([30, 12, 5, 300, null, null, null]);
  });
});

describe("how much has played", () => {
  it("counts the whole song", () => {
    expect([0, 45, 90, 91].map((at) => playedFraction(at, 90, null))).toEqual([0, 0.5, 1, 1]);
  });

  it("counts only the part when one is playing", () => {
    const part = { start: 30, end: 60 };
    expect([29, 30, 45, 60].map((at) => playedFraction(at, 90, part))).toEqual([0, 0, 0.5, 1]);
  });

  it("is unknown until the length is", () => {
    expect(playedFraction(0, Number.NaN, null)).toBeNull();
    expect(playedFraction(5, Infinity, null)).toBeNull();
    expect(playedFraction(0, 0, null)).toBeNull();
  });
});
