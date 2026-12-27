import { describe, expect, it, vi } from "vitest";
import { createPopularSongsLoader } from "./popularSongsLoader.ts";
import { parseSongPopularity, popularSongs } from "./songPopularity.ts";

const THEMES = [
  { themeId: 7, aniListIds: [20, 21], titles: ["Kanashimi wo Yasashisa ni", "悲しみをやさしさに"] },
  { themeId: 8, aniListIds: [], titles: ["Nowhere"] },
];

it("reads a popularity choice, any when it was never saved", () => {
  expect(parseSongPopularity(undefined)).toBe("any");
  expect(parseSongPopularity("favorites")).toBe("favorites");
  expect(parseSongPopularity("best")).toBeNull();
});

describe("popularSongs", () => {
  const songs = popularSongs(THEMES);

  it("matches on show and title, however each site spells it", () => {
    expect(songs.has({ aniListId: 20, titles: ["Kanashimi o Yasashisa ni"] })).toBe(true);
    expect(songs.has({ aniListId: 21, titles: ["x", "悲しみをやさしさに"] })).toBe(true);
    expect(songs.has({ aniListId: 20, titles: ["Rise"] })).toBe(false);
    expect(songs.has({ aniListId: 99, titles: ["Kanashimi o Yasashisa ni"] })).toBe(false);
    expect(songs.has({ aniListId: null, titles: ["Nowhere"] })).toBe(false);
    expect(songs.aniListIds).toEqual([20, 21]);
  });

  it("knows a library song by its AnimeThemes id", () => {
    expect(songs.has({ aniListId: 99, titles: ["Other"], animethemesThemeId: 8 })).toBe(true);
    expect(songs.has({ aniListId: 99, titles: ["Other"], animethemesThemeId: null })).toBe(false);
  });
});

describe("createPopularSongsLoader", () => {
  it("looks each level up once, sharing a lookup under way", async () => {
    const fetchThemes = vi.fn(async () => THEMES);
    const loader = createPopularSongsLoader(fetchThemes);
    expect(loader.current("liked")).toBeUndefined();
    await Promise.all([loader.load("liked"), loader.load("liked")]);
    expect(fetchThemes.mock.calls).toEqual([[20]]);
    expect(loader.current("liked")!.aniListIds).toEqual([20, 21]);
    expect(loader.current("favorites")).toBeUndefined();
  });

  it("gives null after a failure and tries again a minute later", async () => {
    let time = 0;
    const loader = createPopularSongsLoader(async () => Promise.reject(new Error("down")), () => time);
    expect(await loader.load("favorites")).toBeNull();
    expect(loader.current("favorites")).toBeNull();
    time = 60_000;
    expect(loader.current("favorites")).toBeUndefined();
  });
});
