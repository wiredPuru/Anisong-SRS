import { describe, expect, it } from "vitest";
import { songProgress } from "./partySongClock";

describe("song progress on a phone", () => {
  it("runs on between reports, and only while the song plays", () => {
    expect(songProgress({ at: 30, duration: 90, playing: true }, 0)).toEqual({ fraction: 30 / 90, left: 60 });
    expect(songProgress({ at: 30, duration: 90, playing: true }, 15)).toEqual({ fraction: 0.5, left: 45 });
    expect(songProgress({ at: 30, duration: 90, playing: false }, 15)).toEqual({ fraction: 30 / 90, left: 60 });
  });

  it("stops at the end, and counts the last part second as one", () => {
    expect(songProgress({ at: 89, duration: 90, playing: true }, 5)).toEqual({ fraction: 1, left: 0 });
    expect(songProgress({ at: 89.4, duration: 90, playing: true }, 0)?.left).toBe(1);
  });

  it("says nothing without a length", () => {
    expect(songProgress(null, 3)).toBeNull();
    expect(songProgress({ at: 3, duration: null, playing: true }, 3)).toBeNull();
    expect(songProgress({ at: 0, duration: 0, playing: true }, 3)).toBeNull();
  });
});
