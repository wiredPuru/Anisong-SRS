import { describe, expect, it } from "vitest";
import type { EndlessTier } from "./difficultyMix.ts";
import { artistKey, pickEven, pickSpaced, SERIES_WAIT, type SpacedSong } from "./endlessSpacing.ts";

interface Song extends SpacedSong {
  id: number;
}

function seeded(seed = 7) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
let nextId = 0;
const songs = (count: number, tier: EndlessTier, over: Partial<Song> = {}): Song[] =>
  Array.from({ length: count }, () => {
    const id = ++nextId;
    return { id, show: id, series: id, artist: null, tier, themeType: "OP", ...over };
  });

function party(pool: Song[], count: number, options: Partial<Parameters<typeof pickSpaced>[1]> = {}): Song[] {
  const random = seeded();
  const played: Song[] = [];
  while (played.length < count) {
    const batch = pickSpaced(pool.filter((song) => !played.includes(song)), { heard: played, count: 5, hardApart: true, random, ...options });
    if (!batch.length) break;
    played.push(...batch);
  }
  return played;
}

describe("the amounts", () => {
  const pool = [...songs(400, "veryEasy"), ...songs(400, "easy"), ...songs(400, "medium"), ...songs(400, "hard")];
  const tiers = { veryEasy: 12, easy: 30, medium: 50, hard: 8 };

  it("hold over a whole party and over any 20 songs of it", () => {
    const played = party(pool, 400, { tiers });
    const share = (list: Song[], tier: EndlessTier) => list.filter((song) => song.tier === tier).length / list.length;
    for (const tier of ["veryEasy", "easy", "medium", "hard"] as const) expect(share(played, tier)).toBeCloseTo(tiers[tier] / 100, 1);
    for (let at = 0; at + 20 <= played.length; at++) {
      const stretch = played.slice(at, at + 20);
      expect(Math.abs(share(stretch, "medium") - 0.5)).toBeLessThanOrEqual(0.16);
      expect(share(stretch, "hard")).toBeLessThanOrEqual(0.2);
    }
  });

  it("never puts two hard songs together, even when most were asked to be hard", () => {
    const played = party(pool, 300, { tiers: { medium: 20, hard: 80 } });
    expect(played.some((song, i) => song.tier === "hard" && played[i - 1]?.tier === "hard")).toBe(false);
    expect(played.filter((song) => song.tier === "hard").length).toBeGreaterThan(140);
  });

  it("allows hard songs together only when there is nothing else, or ends the batch if asked", () => {
    const hard = songs(5, "hard");
    expect(party(hard, 5, { tiers: { hard: 50 } })).toHaveLength(5);
    expect(pickSpaced([...hard, ...songs(1, "easy")], { heard: [], count: 5, tiers: { easy: 1, hard: 99 }, hardApart: true, stopAtHard: true }).length).toBeLessThanOrEqual(3);
  });

  it("keeps a swapped song from sitting next to a hard one", () => {
    for (let seed = 1; seed < 30; seed++) {
      expect(pickSpaced([...songs(1, "easy"), ...songs(50, "hard")], { heard: [], count: 1, tiers: { easy: 1, hard: 99 }, hardApart: true, hardNext: true, random: seeded(seed) })[0]!.tier).toBe("easy");
    }
  });

  it("evens out openings and endings the same way", () => {
    const mixed = [...songs(200, "easy"), ...songs(200, "easy", { themeType: "ED" })];
    const played = party(mixed, 100, { mix: { OP: 70, ED: 30, IN: 0 } });
    expect(played.filter((song) => song.themeType === "OP").length).toBeGreaterThan(65);
    expect(played.filter((song) => song.themeType === "OP").length).toBeLessThan(75);
  });
});

describe("spacing", () => {
  it("keeps a series away for 100 songs, then lets it back", () => {
    // Two songs of each series, as two seasons.
    const pool = Array.from({ length: 150 }, (_, i) => songs(2, "easy", { series: `series ${i}` })).flat();
    const played = party(pool, 280);
    const gaps = played.flatMap((song, i) => {
      const before = played.slice(0, i).findLastIndex((other) => other.series === song.series);
      return before < 0 ? [] : [i - before - 1];
    });
    expect(gaps.length).toBeGreaterThan(50);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(SERIES_WAIT);
  });

  it("gives back the series that waited longest when all are waiting", () => {
    const [a, b, c] = songs(3, "easy");
    expect(pickSpaced([a!, b!, c!], { heard: [b!, a!, c!], count: 1 })).toEqual([b]);
    expect(pickSpaced([a!, b!, c!], { heard: [b!, a!, c!], count: 1, freshOnly: true })).toEqual([]);
  });

  it("keeps an artist 10 songs apart while others are left", () => {
    const pool = [...songs(30, "easy", { artist: "lisa" }), ...songs(300, "easy")];
    const played = party(pool, 100);
    const at = played.flatMap((song, i) => (song.artist === "lisa" ? [i] : []));
    expect(at.length).toBeGreaterThan(1);
    expect(at.every((i, n) => n === 0 || i - at[n - 1]! > 10)).toBe(true);
  });

  it("picks a show with 100 songs no more often than one with a single song", () => {
    const random = seeded();
    const pool = [...songs(100, "easy", { show: "long", series: "long" }), ...songs(9, "easy")];
    let long = 0;
    for (let i = 0; i < 1000; i++) if (pickSpaced(pool, { heard: [], count: 1, random })[0]!.show === "long") long++;
    expect(long).toBeGreaterThan(60);
    expect(long).toBeLessThan(140);
  });
});

it("falls back to the plain amounts when only what is ahead of its share is left", () => {
  expect(pickEven({ a: 50, b: 50 }, ["a", "b"], new Set(["a"] as const), ["a", "a", "a"])).toBe("a");
  expect(pickEven({ a: 50 }, ["a", "b"] as ("a" | "b")[], new Set(["b"] as const), [])).toBeNull();
});

it("does not hold unknown artists apart from each other", () => {
  expect(artistKey(" LiSA ")).toBe("lisa");
  expect(artistKey("Unknown Artist")).toBeNull();
});
