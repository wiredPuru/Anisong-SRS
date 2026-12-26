import { describe, expect, it } from "vitest";
import type { PartyPositionReport } from "~/composables/usePartyDisplay";
import { blursAt, displayTimeNow, previewSeek } from "./partyPreview";

const report = (over: Partial<PartyPositionReport> = {}): PartyPositionReport => ({ token: "t", currentTime: 10, duration: 90, playing: true, blocked: false, elapsed: 10, ...over });

describe("displayTimeNow", () => {
  it("runs on from the last report only while playing", () => {
    expect(displayTimeNow(report(), 500)).toBe(10.5);
    expect(displayTimeNow(report({ playing: false }), 5000)).toBe(10);
  });

  it("stops at the end of the clip and never runs backwards", () => {
    expect(displayTimeNow(report({ currentTime: 89.8 }), 1000)).toBe(90);
    expect(displayTimeNow(report({ duration: null }), 1000)).toBe(11);
    expect(displayTimeNow(report(), -300)).toBe(10);
  });
});

describe("previewSeek", () => {
  it("only jumps when the copy has drifted", () => {
    expect(previewSeek(10.2, 10)).toBeNull();
    expect(previewSeek(12, 10)).toBe(10);
    expect(previewSeek(0, 10)).toBe(10);
  });
});

describe("blursAt", () => {
  it("counts a blur from its start to a second past its end", () => {
    const box = { start: 5, end: 8, x: 0, y: 0, w: 1, h: 1, kind: "anime" as const };
    expect(blursAt([box], 4.9)).toEqual([]);
    expect(blursAt([box], 5)).toEqual([box]);
    expect(blursAt([box], 8.9)).toEqual([box]);
    expect(blursAt([box], 9)).toEqual([]);
  });
});
