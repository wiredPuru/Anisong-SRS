import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProviderUnavailableError } from "../lib/graphql.ts";
import type { AnisongRandomSong } from "../lib/anisongdb.ts";
import type { DifficultyWeights } from "./difficultyMix.ts";
import type { RankedAnime } from "./partyCatalogGrid.ts";
import { popularSongs } from "./songPopularity.ts";
import type { StudyFilters } from "./studyFilters.ts";

const fetchRandomSongs = vi.fn();
const fetchSongsByMalIds = vi.fn();
let ranking: RankedAnime[] | null = null;

vi.mock("../lib/anisongdb.ts", () => ({ fetchRandomSongs: (...args: unknown[]) => fetchRandomSongs(...args), fetchSongsByMalIds: (...args: unknown[]) => fetchSongsByMalIds(...args) }));
const fetchShowPage = vi.fn();
vi.mock("../lib/anilistShows.ts", () => ({ fetchShowPage: (...args: unknown[]) => fetchShowPage(...args) }));
const resolveIds = vi.fn();
vi.mock("./partyShowIds.ts", () => ({ lazyShowIds: () => resolveIds }));
vi.mock("./popularityCutoffs.ts", () => ({ popularityCutoffs: () => ({ top500: 1000, top1000: 500 }) }));
vi.mock("./popularityRanking.ts", () => ({ rankingWithin: async () => ranking }));

const { noteCatalogShows, pickCatalogSongs, resetCatalogPicker } = await import("./partyCatalogPicker.ts");

const song = (annSongId: number, aniListId: number | null, animeVintage: string | null = "Fall 2013"): AnisongRandomSong => ({
  annSongId,
  aniListId,
  animeVintage,
  guessRate: 60,
  songType: "Opening 1",
  songTitle: `Song ${annSongId}`,
  artistName: "Artist",
  animeEnglish: "Anime",
  animeRomaji: "Anime",
  videoUrl: "https://naedist.animemusicquiz.com/x.webm",
  audioUrl: null,
});

// Ranks 1-1000 for AniList ids 1-1000, MAL id = AniList id + 5000.
const fullRanking: RankedAnime[] = Array.from({ length: 1000 }, (_, i) => ({ aniListId: i + 1, malId: i + 5001, rank: i + 1 }));
const request = (over = {}) => ({ difficulties: { veryEasy: 50 } as DifficultyWeights | null, options: {}, filters: null, seasons: null, queued: new Set<number>(), count: 5, ...over });

beforeEach(() => {
  fetchRandomSongs.mockReset();
  fetchSongsByMalIds.mockReset();
  fetchShowPage.mockReset();
  resolveIds.mockReset().mockResolvedValue({ aniListIds: null, malIds: null });
  ranking = fullRanking;
  resetCatalogPicker();
});

describe("pickCatalogSongs", () => {
  it("draws Very easy from the top-500 band at 50+, one song per show", async () => {
    fetchSongsByMalIds.mockResolvedValue([song(1, 10), song(2, 10), song(3, 20)]);
    const pick = await pickCatalogSongs(request());
    expect(fetchSongsByMalIds.mock.calls[0]![0]).toHaveLength(500);
    expect(fetchSongsByMalIds.mock.calls[0]![1]).toEqual({ start: 50, end: 100, includeUnrated: false });
    expect(pick.songs.map((s) => s.aniListId).sort()).toEqual([10, 20]);
    expect(pick).toMatchObject({ noMatch: false, usedRanking: true });
  });

  it("keeps a band's pool, so the next batch asks AnisongDB nothing", async () => {
    fetchSongsByMalIds.mockResolvedValue([song(1, 10), song(2, 20)]);
    await pickCatalogSongs(request());
    await pickCatalogSongs(request());
    expect(fetchSongsByMalIds).toHaveBeenCalledTimes(1);
    resetCatalogPicker();
    await pickCatalogSongs(request());
    expect(fetchSongsByMalIds).toHaveBeenCalledTimes(2);
  });

  it("refetches a pool after half an hour", async () => {
    fetchSongsByMalIds.mockResolvedValue([song(1, 10)]);
    await pickCatalogSongs(request(), 0);
    await pickCatalogSongs(request(), 31 * 60 * 1000);
    expect(fetchSongsByMalIds).toHaveBeenCalledTimes(2);
  });

  it("drops top-1000 shows from the rest cells", async () => {
    fetchRandomSongs.mockResolvedValue([song(1, 5), song(2, 900), song(3, 4000), song(4, null)]);
    // Hard's only band-free cells are rest/mid and rest/low; make top1000/low empty.
    fetchSongsByMalIds.mockResolvedValue([]);
    const pick = await pickCatalogSongs(request({ difficulties: { hard: 50 } }));
    expect(pick.songs.map((s) => s.annSongId).sort()).toEqual([3, 4]);
  });

  it("tries the tier's other cells before giving up, and says no match only when all are empty", async () => {
    fetchSongsByMalIds.mockResolvedValue([]);
    fetchRandomSongs.mockResolvedValue([]);
    const pick = await pickCatalogSongs(request({ difficulties: { medium: 50 } }));
    expect(fetchSongsByMalIds).toHaveBeenCalledTimes(2);
    expect(fetchRandomSongs).toHaveBeenCalledTimes(1);
    expect(pick).toMatchObject({ songs: [], noMatch: true, usedRanking: true });
  });

  it("is not a no match when a cell had songs that were all queued", async () => {
    fetchSongsByMalIds.mockResolvedValue([song(1, 10)]);
    const pick = await pickCatalogSongs(request({ queued: new Set([1]) }));
    expect(pick).toMatchObject({ songs: [], noMatch: false, usedRanking: true });
  });

  it("is not a no match when a random draw landed only on top-1000 shows", async () => {
    fetchRandomSongs.mockResolvedValue([song(1, 5)]);
    fetchSongsByMalIds.mockResolvedValue([]);
    expect((await pickCatalogSongs(request({ difficulties: { hard: 50 } }))).noMatch).toBe(false);
  });

  it("falls back to guess rate alone while the ranking is missing", async () => {
    ranking = null;
    fetchRandomSongs.mockResolvedValue([song(1, 10)]);
    const pick = await pickCatalogSongs(request());
    expect(fetchRandomSongs.mock.calls[0]![1]).toEqual({ start: 50, end: 100 });
    expect(fetchSongsByMalIds).not.toHaveBeenCalled();
    expect(pick).toMatchObject({ noMatch: false, usedRanking: false });
  });

  it("leaves Random to the whole catalog", async () => {
    fetchRandomSongs.mockResolvedValue([]);
    expect(await pickCatalogSongs(request({ difficulties: null }))).toMatchObject({ songs: [], noMatch: true, usedRanking: false });
    expect(fetchRandomSongs.mock.calls[0]!.slice(0, 2)).toEqual([20, null]);
  });

  it("checks seasons song by song and asks for more when it must", async () => {
    fetchSongsByMalIds.mockResolvedValue([song(1, 10, "Fall 2013"), song(2, 20, "Spring 2013")]);
    const pick = await pickCatalogSongs(request({ seasons: ["SPRING"] }));
    expect(pick.songs.map((s) => s.annSongId)).toEqual([2]);
  });

  it("skips recently queued shows while others remain", async () => {
    fetchSongsByMalIds.mockResolvedValue([song(1, 10), song(2, 20)]);
    noteCatalogShows([song(9, 10)]);
    const pick = await pickCatalogSongs(request({ count: 1 }));
    expect(pick.songs.map((s) => s.aniListId)).toEqual([20]);
  });
});

describe("spacing online songs", () => {
  const heard = (series: number, tier: "hard" | null = null) => ({ series, artist: null, tier, themeType: null });

  it("looks in another cell before bringing back a series that is still waiting", async () => {
    // Easy is top500/mid and top1000/high: the first holds only a waiting show.
    fetchSongsByMalIds.mockImplementation(async (ids: number[]) => (ids[0] === 5001 ? [song(1, 10)] : [song(2, 600)]));
    for (let i = 0; i < 10; i++) {
      const pick = await pickCatalogSongs(request({ difficulties: { easy: 50 }, heard: [heard(10)], count: 1 }));
      expect(pick.songs.map((s) => s.annSongId)).toEqual([2]);
    }
    fetchSongsByMalIds.mockResolvedValue([song(1, 10)]);
    resetCatalogPicker();
    expect((await pickCatalogSongs(request({ difficulties: { easy: 50 }, heard: [heard(10)], count: 1 }))).songs).toHaveLength(1);
  });

  it("mixes difficulties in an order with no two hard songs together", async () => {
    let id = 10_000;
    fetchSongsByMalIds.mockImplementation(async (ids: number[]) => ids.slice(0, 200).map((malId) => song(++id, malId - 5000)));
    fetchRandomSongs.mockImplementation(async () => Array.from({ length: 20 }, () => song(++id, ++id)));
    for (let i = 0; i < 20; i++) {
      const { songs } = await pickCatalogSongs(request({ difficulties: { medium: 30, hard: 70 }, heard: [heard(1, "hard")] }));
      expect(songs.length).toBeGreaterThan(0);
      expect(songs[0]!.tier).toBe("medium");
      expect(songs.some((s, at) => s.tier === "hard" && songs[at - 1]?.tier === "hard")).toBe(false);
    }
  });
});

const EMPTY: StudyFilters = {
  yearMin: null, yearMax: null, seasons: [], scoreMin: null, scoreMax: null, formats: [], studios: [], themeTypes: [], themeMix: null,
  genresInclude: [], genresExclude: [], tagsInclude: [], tagsExclude: [], tagMinRank: 60,
  listAniListIds: null, listSource: null,
};
const show = (aniListId: number, averageScore = 80) => ({
  aniListId, malId: aniListId + 5000, popularity: 2000, year: 2010, season: "FALL", format: "TV", averageScore, genres: [], tags: [],
});

describe("pickCatalogSongs with show filters", () => {
  const scored = (over = {}) => request({ filters: { ...EMPTY, scoreMin: 65 }, options: { song_types: ["opening", "ending"], genres: { exclude: ["x"] } }, ...over });

  it("draws from the shows AniList matched and reports a complete pool", async () => {
    fetchShowPage.mockResolvedValue({ shows: [show(1), show(2), show(3, 40)], hasNextPage: false });
    fetchSongsByMalIds.mockResolvedValue([song(1, 1), song(2, 2), song(3, 3), song(4, 99)]);
    const pick = await pickCatalogSongs(scored());
    expect(fetchSongsByMalIds).toHaveBeenCalledWith([5001, 5002], null, { song_types: ["opening", "ending"] });
    expect(pick.songs.map((s) => s.annSongId).sort()).toEqual([1, 2]);
    expect(pick).toMatchObject({ usedShowPool: true, matching: 2, usedUp: false, noMatch: false });
    expect(await pickCatalogSongs(scored({ queued: new Set([1, 2]) }))).toMatchObject({ songs: [], usedUp: true });
    expect(fetchShowPage).toHaveBeenCalledTimes(1);
  });

  it("says no match when AniList has no such show", async () => {
    fetchShowPage.mockResolvedValue({ shows: [], hasNextPage: false });
    expect(await pickCatalogSongs(scored())).toMatchObject({ noMatch: true, songs: [] });
    expect(fetchSongsByMalIds).not.toHaveBeenCalled();
  });

  it("falls back to the grid for a minute when AniList fails, then tries it again", async () => {
    fetchShowPage.mockRejectedValue(new Error("down"));
    fetchSongsByMalIds.mockResolvedValue([song(1, 10)]);
    expect(await pickCatalogSongs(scored(), 1000)).toMatchObject({ usedShowPool: false, songs: [{ annSongId: 1 }] });
    await pickCatalogSongs(scored(), 30_000);
    expect(fetchShowPage).toHaveBeenCalledTimes(1);
    await pickCatalogSongs(scored(), 62_000);
    expect(fetchShowPage).toHaveBeenCalledTimes(2);
  });

  it("narrows the pages to a studio's shows, and falls back when that lookup fails", async () => {
    const byStudio = { filters: { ...EMPTY, studios: ["Shaft"] } };
    resolveIds.mockResolvedValue({ aniListIds: [1], malIds: null });
    fetchShowPage.mockResolvedValue({ shows: [show(1)], hasNextPage: false });
    fetchSongsByMalIds.mockResolvedValue([song(1, 1)]);
    expect(await pickCatalogSongs(request(byStudio), 20_000_000)).toMatchObject({ usedShowPool: true, matching: 1 });
    expect(fetchShowPage.mock.calls[0]![3]).toEqual({ aniListIds: [1], malIds: null });
    resetCatalogPicker();
    resolveIds.mockRejectedValue(new Error("down"));
    expect(await pickCatalogSongs(request(byStudio), 20_000_000)).toMatchObject({ usedShowPool: false });
  });

  it("waits out another request's recovery instead of giving up AniList", async () => {
    vi.useFakeTimers();
    try {
      fetchShowPage.mockRejectedValueOnce(new ProviderUnavailableError("AniList")).mockResolvedValue({ shows: [show(1)], hasNextPage: false });
      fetchSongsByMalIds.mockResolvedValue([song(1, 1)]);
      const pick = pickCatalogSongs(scored(), 30_000_000);
      await vi.advanceTimersByTimeAsync(1500);
      expect(await pick).toMatchObject({ usedShowPool: true, matching: 1 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves AniList alone for as long as it asked", async () => {
    fetchShowPage.mockRejectedValue(new ProviderUnavailableError("AniList", 120_000));
    fetchSongsByMalIds.mockResolvedValue([song(1, 10)]);
    await pickCatalogSongs(scored(), 35_000_000);
    await pickCatalogSongs(scored(), 35_100_000);
    expect(fetchShowPage).toHaveBeenCalledTimes(1);
    await pickCatalogSongs(scored(), 35_121_000);
    expect(fetchShowPage).toHaveBeenCalledTimes(2);
  });

  it("lets an AnisongDB failure through rather than blaming AniList", async () => {
    fetchShowPage.mockResolvedValue({ shows: [show(1)], hasNextPage: false });
    fetchSongsByMalIds.mockRejectedValue(new Error("anisongdb down"));
    await expect(pickCatalogSongs(scored(), 40_000_000)).rejects.toThrow("anisongdb down");
    fetchSongsByMalIds.mockResolvedValue([song(1, 1)]);
    expect((await pickCatalogSongs(scored(), 40_000_000)).songs).toHaveLength(1);
  });
});

describe("pickCatalogSongs with a popularity choice", () => {
  const popular = popularSongs([
    { themeId: 1, aniListIds: [1], titles: ["Song 1"] },
    { themeId: 2, aniListIds: [2], titles: ["Song 2"] },
  ]);

  it("asks AniList only for shows with a popular song, and keeps only those songs", async () => {
    fetchShowPage.mockResolvedValue({ shows: [show(1), show(2)], hasNextPage: false });
    fetchSongsByMalIds.mockResolvedValue([song(1, 1), song(11, 1), song(2, 2)]);
    const pick = await pickCatalogSongs(request({ difficulties: null, popular }));
    expect(fetchShowPage.mock.calls[0]![3]).toEqual({ aniListIds: [1, 2], malIds: null });
    expect(pick.songs.map((s) => s.annSongId).sort()).toEqual([1, 2]);
  });

  it("stays inside a list filter's shows", async () => {
    resolveIds.mockResolvedValue({ aniListIds: [2, 3], malIds: null });
    fetchShowPage.mockResolvedValue({ shows: [], hasNextPage: false });
    await pickCatalogSongs(request({ difficulties: null, popular }));
    expect(fetchShowPage.mock.calls[0]![3]).toEqual({ aniListIds: [2], malIds: null });
  });

  it("still filters when AniList is down", async () => {
    fetchShowPage.mockRejectedValue(new Error("down"));
    fetchRandomSongs.mockResolvedValue([song(1, 1), song(5, 5)]);
    const pick = await pickCatalogSongs(request({ difficulties: null, popular }), 0);
    expect(pick.songs.map((s) => s.annSongId)).toEqual([1]);
  });
});

describe("pickCatalogSongs with several difficulties", () => {
  const mixed = { easy: 25, medium: 75 };

  it("rolls each song's tier over the grid", async () => {
    let id = 0;
    const byColumn = { 50: "high", 30: "mid", 0: "low" } as Record<number, string>;
    const column = new Map<number, string>();
    const make = (band: string, range: { start: number }) =>
      Array.from({ length: 40 }, () => {
        id++;
        column.set(id, `${band}/${byColumn[range.start]}`);
        return song(id, 10_000 + id);
      });
    fetchSongsByMalIds.mockImplementation(async (malIds: number[], range) => make(malIds[0] === 5001 ? "top500" : "top1000", range));
    fetchRandomSongs.mockImplementation(async (_n, range) => make("rest", range));
    let easy = 0;
    for (let i = 0; i < 200; i++) {
      const pick = await pickCatalogSongs(request({ difficulties: mixed }));
      expect(pick.songs).toHaveLength(5);
      expect(pick.dryTiers).toEqual([]);
      easy += pick.songs.filter((s) => ["top500/mid", "top1000/high"].includes(column.get(s.annSongId)!)).length;
    }
    expect(easy / 1000).toBeGreaterThan(0.19);
    expect(easy / 1000).toBeLessThan(0.31);
  });

  it("gives an empty tier's share to the others and names it", async () => {
    fetchSongsByMalIds.mockImplementation(async (_ids, range: { start: number }) => (range.start === 50 ? Array.from({ length: 20 }, (_, i) => song(i + 1, i + 1)) : []));
    fetchRandomSongs.mockResolvedValue([]);
    const pick = await pickCatalogSongs(request({ difficulties: { veryEasy: 1, medium: 99 }, random: () => 0.5 }));
    expect(pick.songs).toHaveLength(5);
    expect(pick).toMatchObject({ dryTiers: ["medium"], noMatch: false });
  });

  it("says no match only once every ticked tier is empty", async () => {
    fetchSongsByMalIds.mockResolvedValue([]);
    fetchRandomSongs.mockResolvedValue([]);
    const pick = await pickCatalogSongs(request({ difficulties: mixed }));
    expect(pick).toMatchObject({ songs: [], noMatch: true });
    expect([...pick.dryTiers].sort()).toEqual(["easy", "medium"]);
  });

  it("draws every ticked tier from one show pool, whatever the amounts", async () => {
    const filters = { ...EMPTY, scoreMin: 65 };
    fetchShowPage.mockImplementation(async (_f, bounds: { min: number | null }) => ({ shows: bounds.min === 1000 ? Array.from({ length: 40 }, (_, i) => show(i + 1)) : [], hasNextPage: false }));
    // Top 500 shows: 30-50 is Easy, under 30 is Medium.
    fetchSongsByMalIds.mockImplementation(async (malIds: number[]) => malIds.map((id) => ({ ...song(id, id - 5000), guessRate: id % 2 ? 40 : 10 })));
    const at = 50_000_000;
    const pick = await pickCatalogSongs(request({ difficulties: mixed, filters, count: 30 }), at);
    expect(new Set(pick.songs.map((s) => s.guessRate))).toEqual(new Set([40, 10]));
    expect(pick).toMatchObject({ usedShowPool: true, matching: 40, dryTiers: [] });
    const calls = fetchShowPage.mock.calls.length;
    const again = await pickCatalogSongs(request({ difficulties: { easy: 90, medium: 10 }, filters, queued: new Set(Array.from({ length: 40 }, (_, i) => 5001 + i).filter((id) => id % 2)) }), at);
    expect(fetchShowPage).toHaveBeenCalledTimes(calls);
    expect(again.dryTiers).toEqual(["easy"]);
    expect(again.songs.every((s) => s.guessRate === 10)).toBe(true);
  });
});
