import { describe, expect, it } from "vitest";
import { barBins, createBarFollower } from "./partyMusicBars";

describe("barBins", () => {
  it("gives every bar at least one bin, rising in pitch, inside the spectrum", () => {
    const bins = barBins(40, 2048, 48_000);
    expect(bins).toHaveLength(40);
    for (const [i, [start, end]] of bins.entries()) {
      expect(end).toBeGreaterThan(start);
      expect(end).toBeLessThanOrEqual(2048);
      if (i) expect(start).toBeGreaterThanOrEqual(bins[i - 1]![0]);
    }
  });
});

describe("createBarFollower", () => {
  const bins: [number, number][] = [[0, 1]];
  const step = (follow: ReturnType<typeof createBarFollower>, level: number) => follow(new Uint8Array([level]), bins, 1 / 60)[0]!;

  it("stays down in silence", () => {
    const follow = createBarFollower(1);
    for (let i = 0; i < 60; i++) expect(step(follow, 0)).toBe(0);
  });

  it("jumps on a beat and eases down after it, even in a loud song", () => {
    const follow = createBarFollower(1);
    for (let i = 0; i < 60; i++) step(follow, 190);
    const before = step(follow, 190);
    const beat = step(follow, 240);
    const after = step(follow, 190);
    expect(beat).toBeGreaterThan(before + 0.4);
    expect(after).toBeLessThan(beat);
    expect(after).toBeGreaterThan(before);
  });
});
