import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { compactSourceBadges, dueLabel, isDueNow, sourceBadges } from "./cardDisplay";

const NO_SOURCES = {
  localVideoPath: null,
  localAudioPath: null,
  animethemesVideoUrl: null,
  animethemesAudioUrl: null,
};

describe("dueLabel / isDueNow", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 26, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const at = (...parts: [number, number, number, number?]) =>
    ({ nextReviewAt: new Date(parts[0], parts[1], parts[2], parts[3] ?? 0).toISOString() });

  it("reads Today for a card overdue by days", () => {
    expect(dueLabel(at(2026, 8, 20), 4)).toBe("Today");
    expect(isDueNow(at(2026, 8, 20), 4)).toBe(true);
  });

  it("is due all through the study day it falls in, up to the start of the next", () => {
    for (const card of [at(2026, 8, 26, 18), at(2026, 8, 27, 3)]) {
      expect(dueLabel(card, 4)).toBe("Today");
      expect(isDueNow(card, 4)).toBe(true);
    }
    expect(dueLabel(at(2026, 8, 27, 4), 4)).toBe("in 1d");
    expect(isDueNow(at(2026, 8, 27, 4), 4)).toBe(false);
    expect(dueLabel(at(2026, 8, 27, 3), 0)).toBe("in 1d");
  });

  it("counts whole study days ahead", () => {
    expect(dueLabel(at(2026, 9, 10, 5), 4)).toBe("in 14d");
  });

  it("reads - for an unparseable date", () => {
    expect(dueLabel({ nextReviewAt: "not a date" }, 4)).toBe("-");
    expect(isDueNow({ nextReviewAt: "not a date" }, 4)).toBe(false);
  });
});

describe("compactSourceBadges", () => {
  it("prefers local over remote for the same kind", () => {
    expect(
      compactSourceBadges({ ...NO_SOURCES, localVideoPath: "/a.webm", animethemesVideoUrl: "https://x/a.webm" }),
    ).toEqual(["VID"]);
  });

  it("stars a remote-only kind", () => {
    expect(
      compactSourceBadges({ ...NO_SOURCES, animethemesVideoUrl: "https://x/a.webm", localAudioPath: "/a.mp3" }),
    ).toEqual(["VID*", "AUD"]);
  });

  it("is empty for a card with no source", () => {
    expect(compactSourceBadges(NO_SOURCES)).toEqual([]);
  });
});

describe("sourceBadges", () => {
  it("lists every source, local before remote", () => {
    expect(
      sourceBadges({
        localVideoPath: "/a.webm",
        localAudioPath: "/a.mp3",
        animethemesVideoUrl: "https://x/a.webm",
        animethemesAudioUrl: "https://x/a.ogg",
      }),
    ).toEqual(["Local video", "Local audio", "Remote video", "Remote audio"]);
  });

  it("is empty for a card with no source", () => {
    expect(sourceBadges(NO_SOURCES)).toEqual([]);
  });
});
