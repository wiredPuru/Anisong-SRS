import { describe, expect, it, vi } from "vitest";
import { lazyShowIds, resolveShowIds, type ShowIdDeps } from "./partyShowIds.ts";
import type { StudyFilters } from "./studyFilters.ts";

const EMPTY: StudyFilters = {
  yearMin: null, yearMax: null, seasons: [], scoreMin: null, scoreMax: null, formats: [], studios: [], themeTypes: [], themeMix: null,
  genresInclude: [], genresExclude: [], tagsInclude: [], tagsExclude: [], tagMinRank: 60,
  listAniListIds: null, listSource: null,
};
const deps = (over: Partial<ShowIdDeps> = {}): ShowIdDeps => ({
  aniListCompleted: async () => [{ aniListId: 1 }, { aniListId: 2 }, { aniListId: 2 }],
  malCompleted: async () => [{ malId: 51 }, { malId: 52 }],
  studioShows: async (name) => (name === "Shaft" ? [2, 3] : name === "Madhouse" ? [4] : []),
  ...over,
});
const list = (site: "anilist" | "mal", fetchedAt = "t") => ({ listAniListIds: [], listSource: { site, username: "u", fetchedAt } });
const resolve = (filters: Partial<StudyFilters>, over?: Partial<ShowIdDeps>) => resolveShowIds({ ...EMPTY, ...filters }, deps(over));

describe("resolveShowIds", () => {
  it("leaves both ids open with neither filter set", async () => {
    expect(await resolve({})).toEqual({ aniListIds: null, malIds: null });
  });

  it("takes any picked studio, and nothing for one AniList does not know", async () => {
    expect(await resolve({ studios: ["Shaft", "Madhouse"] })).toEqual({ aniListIds: [2, 3, 4], malIds: null });
    expect(await resolve({ studios: ["Nope"] })).toEqual({ aniListIds: [], malIds: null });
  });

  it("uses the whole list, whatever part of it is in the library", async () => {
    expect(await resolve(list("anilist"))).toEqual({ aniListIds: [1, 2], malIds: null });
    expect(await resolve(list("mal"))).toEqual({ aniListIds: null, malIds: [51, 52] });
  });

  it("needs both when a studio and a list are set", async () => {
    expect(await resolve({ studios: ["Shaft"], ...list("anilist") })).toEqual({ aniListIds: [2], malIds: null });
    expect(await resolve({ studios: ["Shaft"], ...list("mal") })).toEqual({ aniListIds: [2, 3], malIds: [51, 52] });
  });

  it("asks MyAnimeList again only after a refresh", async () => {
    const malCompleted = vi.fn(async () => [{ malId: 9 }]);
    await resolve(list("mal", "first"), { malCompleted });
    await resolve(list("mal", "first"), { malCompleted });
    expect(malCompleted).toHaveBeenCalledTimes(1);
    await resolve(list("mal", "second"), { malCompleted });
    expect(malCompleted).toHaveBeenCalledTimes(2);
  });
});

describe("lazyShowIds", () => {
  it("shares one lookup, and tries again after a failure", async () => {
    const studioShows = vi.fn<ShowIdDeps["studioShows"]>().mockRejectedValueOnce(new Error("down")).mockResolvedValue([7]);
    const ids = lazyShowIds({ ...EMPTY, studios: ["Shaft"] }, deps({ studioShows }));
    await expect(ids()).rejects.toThrow("down");
    await Promise.all([ids(), ids()]);
    expect(await ids()).toEqual({ aniListIds: [7], malIds: null });
    expect(studioShows).toHaveBeenCalledTimes(2);
  });
});
