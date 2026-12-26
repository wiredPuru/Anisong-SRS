import { describe, expect, it, vi } from "vitest";
import type { CatalogShow, PopularityBounds } from "../lib/anilistShows.ts";
import type { AnisongRandomSong } from "../lib/anisongdb.ts";
import { bandBounds, createPageSampler, createShowPool, hasShowFilters, showMatches } from "./partyShowPool.ts";
import type { StudyFilters } from "./studyFilters.ts";

const EMPTY: StudyFilters = {
  yearMin: null, yearMax: null, seasons: [], scoreMin: null, scoreMax: null, formats: [], studios: [], themeTypes: [], themeMix: null,
  genresInclude: [], genresExclude: [], tagsInclude: [], tagsExclude: [], tagMinRank: 60,
  listAniListIds: null, listSource: null,
};
const CUTOFFS = { top500: 1000, top1000: 500 };
const show = (aniListId: number, over: Partial<CatalogShow> = {}): CatalogShow => ({
  aniListId, malId: aniListId + 5000, popularity: 2000, year: 2010, season: "FALL", format: "TV", averageScore: 80,
  genres: ["Comedy"], tags: [{ name: "Band", rank: 70 }], ...over,
});
const song = (annSongId: number, aniListId: number, guessRate: number | null = 60, songType = "Opening 1"): AnisongRandomSong => ({
  annSongId, aniListId, guessRate, songType, songTitle: "S", artistName: "A", animeEnglish: "E", animeRomaji: "R", animeVintage: null, videoUrl: "v", audioUrl: null,
});
const random = () => {
  let seed = 11;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};

describe("hasShowFilters", () => {
  it("counts only filters on the show itself", () => {
    expect(hasShowFilters(null)).toBe(false);
    expect(hasShowFilters({ ...EMPTY, themeTypes: ["OP"], themeMix: { OP: 70, ED: 30, IN: 0 } })).toBe(false);
    expect(hasShowFilters({ ...EMPTY, scoreMin: 0 })).toBe(true);
    expect(hasShowFilters({ ...EMPTY, tagsExclude: ["Gore"] })).toBe(true);
    expect(hasShowFilters({ ...EMPTY, studios: ["Shaft"] })).toBe(true);
    expect(hasShowFilters({ ...EMPTY, listAniListIds: [], listSource: { site: "anilist", username: "u", fetchedAt: "t" } })).toBe(true);
  });
});

describe("showMatches", () => {
  const matches = (filters: Partial<StudyFilters>, over: Partial<CatalogShow> = {}) => showMatches(show(1, over), { ...EMPTY, ...filters });

  it("keeps bounds inclusive and drops unknown values", () => {
    expect(matches({ yearMin: 2010, yearMax: 2010, scoreMin: 80, scoreMax: 80 })).toBe(true);
    expect(matches({ yearMax: 2009 })).toBe(false);
    expect(matches({ scoreMin: 1 }, { averageScore: null })).toBe(false);
    expect(matches({ yearMin: 1950 }, { year: null })).toBe(false);
    expect(matches({ seasons: ["FALL"] }, { season: null })).toBe(false);
    expect(matches({ formats: ["OVA"] })).toBe(false);
    expect(matches({}, { averageScore: null, year: null, format: null })).toBe(true);
  });

  it("needs every included genre and tag, at the minimum relevance", () => {
    expect(matches({ genresInclude: ["Comedy", "Music"] })).toBe(false);
    expect(matches({ genresExclude: ["Comedy"] })).toBe(false);
    expect(matches({ tagsInclude: ["Band"], tagMinRank: 70 })).toBe(true);
    expect(matches({ tagsInclude: ["Band"], tagMinRank: 71 })).toBe(false);
    expect(matches({ tagsExclude: ["Band"], tagMinRank: 71 })).toBe(true);
  });
});

describe("bandBounds", () => {
  it("splits popularity with no gap or overlap", () => {
    expect(bandBounds("top500", CUTOFFS)).toEqual({ min: 1000, max: null });
    expect(bandBounds("top1000", CUTOFFS)).toEqual({ min: 500, max: 999 });
    expect(bandBounds("rest", CUTOFFS)).toEqual({ min: null, max: 499 });
    expect(bandBounds("any", CUTOFFS)).toEqual({ min: null, max: null });
  });
});

describe("createPageSampler", () => {
  const pagesOf = (count: number) => vi.fn(async (page: number) => ({ shows: page <= count ? [show(page)] : [], hasNextPage: page < count }));

  it("settles a one-page result with one request", async () => {
    const fetchPage = pagesOf(1);
    const sampler = createPageSampler(fetchPage, { random: random() });
    expect((await sampler.next(5)).map((s) => s.aniListId)).toEqual([1]);
    expect(sampler.complete()).toBe(true);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("is complete and empty when nothing matches", async () => {
    const sampler = createPageSampler(pagesOf(0));
    expect(await sampler.next(5)).toEqual([]);
    expect(sampler.complete()).toBe(true);
  });

  it("hands out every page of a short result exactly once", async () => {
    const fetchPage = pagesOf(7);
    const sampler = createPageSampler(fetchPage, { random: random() });
    const seen: number[] = [];
    for (let i = 0; i < 10 && !sampler.complete(); i++) seen.push(...(await sampler.next(5)).map((s) => s.aniListId));
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const pages = fetchPage.mock.calls.map(([page]) => page);
    expect(new Set(pages).size).toBe(pages.length);
  });

  it("samples a wide result without the most popular page", async () => {
    const fetchPage = pagesOf(68);
    const sampler = createPageSampler(fetchPage, { random: random() });
    const pages = (await sampler.next(5)).map((s) => s.aniListId);
    expect(pages).toHaveLength(5);
    expect(pages).not.toContain(1);
    expect(sampler.complete()).toBe(false);
    expect(fetchPage.mock.calls.length).toBeLessThan(12);
  });
});

describe("createShowPool", () => {
  it("keeps only songs in the tier's cells, grouped by cell", async () => {
    const byBand = (bounds: PopularityBounds) => (bounds.min === 1000 ? [show(1)] : [show(2, { popularity: 700 })]);
    const pool = createShowPool({
      filters: { ...EMPTY, scoreMin: 60 },
      tiers: ["easy"],
      cutoffs: CUTOFFS,
      fetchPage: async (bounds) => ({ shows: byBand(bounds), hasNextPage: false }),
      // Easy: top 500 at 30-50 (or unrated), top 1000 at 50+.
      fetchSongs: async () => [song(1, 1, 40), song(2, 1, 60), song(3, 1, null), song(4, 2, 55), song(5, 2, 45)],
    });
    await pool.extend();
    expect(pool.songs.map((s) => [s.annSongId, s.group])).toEqual([[1, "top500/mid"], [3, "top500/mid"], [4, "top1000/high"]]);
    expect(pool.complete()).toBe(true);
  });

  it("covers every ticked difficulty from one set of bands, and refills only the bands asked for", async () => {
    const fetchPage = vi.fn(async (bounds: PopularityBounds, page: number) => ({ shows: bounds.min === 1000 ? [show(page)] : [show(100 + page, { popularity: 700 })], hasNextPage: page < 18 }));
    const pool = createShowPool({
      filters: { ...EMPTY, scoreMin: 60 }, tiers: ["veryEasy", "easy"], cutoffs: CUTOFFS, fetchPage, random: random(),
      fetchSongs: async (malIds) => malIds.flatMap((id) => [song(id * 2, id - 5000, 60), song(id * 2 + 1, id - 5000, 40)]),
    });
    await pool.extend();
    expect(new Set(pool.songs.map((s) => s.tier))).toEqual(new Set(["veryEasy", "easy"]));
    expect(fetchPage.mock.calls.every(([bounds]) => bounds.min !== null)).toBe(true);
    fetchPage.mockClear();
    await pool.extend(["veryEasy"]);
    expect(fetchPage).toHaveBeenCalled();
    expect(fetchPage.mock.calls.every(([bounds]) => bounds.min === 1000)).toBe(true);
    while (!pool.completeFor("veryEasy")) await pool.extend(["veryEasy"]);
    expect(pool.completeFor("easy")).toBe(false);
  });

  it("shares a load in progress, and keeps shows whose songs failed to load", async () => {
    const fetchPage = vi.fn(async () => ({ shows: [show(1)], hasNextPage: false }));
    const fetchSongs = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue([song(1, 1)]);
    const pool = createShowPool({ filters: { ...EMPTY, scoreMin: 60 }, tiers: null, cutoffs: CUTOFFS, fetchPage, fetchSongs });
    const both = await Promise.allSettled([pool.extend(), pool.extend()]);
    expect(both.map((r) => r.status)).toEqual(["rejected", "rejected"]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(pool.complete()).toBe(false);
    await pool.extend();
    expect(pool.songs).toHaveLength(1);
    expect(pool.complete()).toBe(true);
  });
});
