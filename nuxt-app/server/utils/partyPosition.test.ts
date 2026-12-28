import { describe, expect, it } from "vitest";
import { parsePartyPosition } from "./partyPosition.ts";

const valid = { token: "song-1", currentTime: 4, duration: 90, playing: false, blocked: true, elapsed: 3, ended: false };

describe("parsePartyPosition", () => {
  it("keeps a sensible part and drops any other", () => {
    expect(parsePartyPosition({ ...valid, part: { start: 10, end: 40 } })).toEqual({ ...valid, part: { start: 10, end: 40 } });
    for (const part of [null, {}, { start: 40, end: 10 }, { start: -1, end: 10 }, { start: "1", end: 10 }]) expect(parsePartyPosition({ ...valid, part })).toEqual(valid);
  });

  it("passes a blocked report to the host unchanged", () => {
    expect(parsePartyPosition(valid)).toEqual(valid);
    expect(parsePartyPosition({ ...valid, blocked: false, playing: true })).toEqual({ ...valid, blocked: false, playing: true });
  });

  it("reads ended as true only when it is exactly true", () => {
    expect(parsePartyPosition({ ...valid, ended: true })?.ended).toBe(true);
    expect(parsePartyPosition({ ...valid, ended: "true" })?.ended).toBe(false);
    const { ended: _omitted, ...withoutEnded } = valid;
    expect(parsePartyPosition(withoutEnded)?.ended).toBe(false);
  });

  it("requires a boolean blocked flag", () => {
    expect(parsePartyPosition({ ...valid, blocked: undefined })).toBeNull();
    expect(parsePartyPosition({ ...valid, blocked: "true" })).toBeNull();
  });

  it("keeps existing time validation and clamps negative elapsed time", () => {
    expect(parsePartyPosition({ ...valid, elapsed: -2 })).toEqual({ ...valid, elapsed: 0 });
    expect(parsePartyPosition({ ...valid, currentTime: -1 })).toBeNull();
    expect(parsePartyPosition({ ...valid, duration: Number.NaN })).toBeNull();
  });
});
