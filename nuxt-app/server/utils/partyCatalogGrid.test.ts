import { describe, expect, it } from "vitest";
import { bandMalIds, columnRange, drawMixed, rankBand, rankIndex, TIER_CELLS, type RankedAnime } from "./partyCatalogGrid.ts";
import { createSeriesIndex } from "./seriesIndex.ts";

const cells = (tier: keyof typeof TIER_CELLS) => TIER_CELLS[tier].map((cell) => `${cell.band}/${cell.column}`).sort();

describe("TIER_CELLS", () => {
  it("matches the popularity x guess-rate table", () => {
    expect(cells("veryEasy")).toEqual(["top500/high"]);
    expect(cells("easy")).toEqual(["top1000/high", "top500/mid"]);
    expect(cells("medium")).toEqual(["rest/high", "top1000/mid", "top500/low"]);
    expect(cells("hard")).toEqual(["rest/low", "rest/mid", "top1000/low"]);
  });

  it("uses every cell exactly once", () => {
    const all = Object.values(TIER_CELLS).flat().map((cell) => `${cell.band}/${cell.column}`);
    expect(new Set(all).size).toBe(9);
    expect(all).toHaveLength(9);
  });
});

describe("columnRange", () => {
  it("gives non-overlapping ranges, with unrated songs only in the middle", () => {
    expect(columnRange("high")).toEqual({ start: 50, end: 100, includeUnrated: false });
    expect(columnRange("mid")).toEqual({ start: 30, end: 49.9, includeUnrated: true });
    expect(columnRange("low")).toEqual({ start: 0, end: 29.9, includeUnrated: false });
  });
});

const ranking: RankedAnime[] = Array.from({ length: 1001 }, (_, i) => ({
  aniListId: 10_000 + i + 1,
  malId: i === 2 || i === 600 ? null : 20_000 + i + 1,
  rank: i + 1,
}));

describe("rankBand", () => {
  const ranks = rankIndex(ranking);
  it("splits at 500 and 1000", () => {
    expect(rankBand(10_001, ranks)).toBe("top500");
    expect(rankBand(10_500, ranks)).toBe("top500");
    expect(rankBand(10_501, ranks)).toBe("top1000");
    expect(rankBand(11_000, ranks)).toBe("top1000");
    expect(rankBand(11_001, ranks)).toBe("rest");
  });

  it("puts unranked and unknown shows in the rest", () => {
    expect(rankBand(5, ranks)).toBe("rest");
    expect(rankBand(null, ranks)).toBe("rest");
  });
});

describe("bandMalIds", () => {
  it("lists a band's MAL ids, skipping shows with none", () => {
    const top = bandMalIds(ranking, "top500");
    expect(top).toHaveLength(499);
    expect(top[0]).toBe(20_001);
    expect(top).not.toContain(20_003);
    const next = bandMalIds(ranking, "top1000");
    expect(next).toHaveLength(499);
    expect(next[0]).toBe(20_501);
    expect(next.at(-1)).toBe(21_000);
  });
});

describe("drawMixed", () => {
  const seeded = () => {
    let seed = 7;
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  };
  const make = (count: number, themeType: "OP" | "ED" | "IN", from: number, group?: string) =>
    Array.from({ length: count }, (_, i) => ({ annSongId: from + i, aniListId: from + i, themeType, group }));
  const draw = (pool: ReturnType<typeof make>, over = {}) =>
    drawMixed(pool, { queued: new Set<number>(), heard: [], count: 5, mix: { OP: 70, ED: 30, IN: 0 }, random: seeded(), ...over });

  it("follows the mix even when the pool is mostly the other type", () => {
    const picked = draw([...make(300, "OP", 0), ...make(900, "ED", 1000), ...make(50, "IN", 5000)], { count: 300 });
    const openings = picked.filter((song) => song.themeType === "OP").length;
    expect(openings).toBeGreaterThan(185);
    expect(openings).toBeLessThan(235);
    expect(picked.some((song) => song.themeType === "IN")).toBe(false);
  });

  it("keeps a season away from one heard before the two were known to belong together", () => {
    const index = createSeriesIndex();
    index.addTitle(50, "Yuru Yuri♪♪");
    const heard = [{ series: index.keyOf(50), artist: null, tier: null, themeType: null }];
    const seriesOf = (id: number, title?: string) => (title && index.addTitle(id, title), index.keyOf(id));
    const pool = [{ ...make(1, "OP", 5)[0]!, animeRomaji: "Yuru Yuri" }, { ...make(1, "OP", 60)[0]!, animeRomaji: "Naruto" }];
    expect(drawMixed(pool, { queued: new Set(), heard, seriesOf, count: 1, mix: null, random: () => 0 }).map((song) => song.aniListId)).toEqual([60]);
  });

  it("uses the other type once one runs out", () => {
    const picked = draw([...make(1, "OP", 0), ...make(9, "ED", 100)], { count: 6 });
    expect(picked).toHaveLength(6);
    expect(new Set(picked.map((song) => song.annSongId)).size).toBe(6);
  });

  it("draws small and large groups about as often", () => {
    const picked = draw([...make(100, "OP", 0, "small"), ...make(900, "OP", 1000, "large")], { count: 100, mix: null });
    const small = picked.filter((song) => song.group === "small").length;
    expect(small).toBeGreaterThan(35);
    expect(small).toBeLessThan(65);
  });

  const heard = (...series: number[]) => series.map((id) => ({ series: id, artist: null, tier: null, themeType: null }));

  it("takes one song per show, and treats songs with no AniList id as their own", () => {
    const [first, ...rest] = make(4, "OP", 1);
    const pool = [first!, { ...rest[0]!, aniListId: 1 }, { ...rest[1]!, aniListId: null }, { ...rest[2]!, aniListId: null }];
    expect(draw(pool)).toHaveLength(3);
  });

  it("counts seasons as one series", () => {
    const pool = make(3, "OP", 1);
    const seriesOf = (id: number) => (id === 2 ? 1 : id);
    expect(draw(pool, { heard: heard(1), seriesOf, count: 1 }).map((song) => song.annSongId)).toEqual([3]);
    expect(draw(pool, { heard: heard(1, 3), seriesOf, freshOnly: true })).toEqual([]);
  });

  it("skips queued songs, and recent shows while a fresh one remains", () => {
    const pool = make(4, "OP", 1);
    expect(draw(pool, { queued: new Set([1]), heard: heard(2, 3), count: 1 }).map((song) => song.annSongId)).toEqual([4]);
    expect(draw(pool, { queued: new Set([1, 4]), heard: heard(2, 3), count: 1 }).map((song) => song.annSongId)).toEqual([2]);
    expect(draw(pool, { queued: new Set([1, 2, 3, 4]) })).toEqual([]);
  });
});
