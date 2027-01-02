import { beforeEach, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { card, mediaLibrarySettings } from "../db/schema.ts";
import { getOrCreateArtist, upsertAnime, upsertSong } from "./lookup.ts";
import { fromAnimeThemes, fromAnisongDb } from "./partyHistoryAdd.ts";
import { findThemeSong, markLibrary, parseThemePick } from "./themeHistoryPick.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});
vi.mock("./partyHistoryAdd.ts", async (original) => ({ ...(await original<object>()), fromAnisongDb: vi.fn(), fromAnimeThemes: vi.fn() }));

const anisong = vi.mocked(fromAnisongDb);
const animethemes = vi.mocked(fromAnimeThemes);
const clip = (videoUrl: string) => ({
  fixedClip: false,
  catalog: { annSongId: 1, themeSlot: "OP1", songTitle: "New", artistName: "A", animeEnglish: "Show", animeRomaji: "Show", videoUrl, audioUrl: null, aniListId: 7 },
});
const pick = (song: string, slot = "OP1") => ({ aniListId: 7, slot, song, version: null, exactSlot: false });
const setClipSource = (clipSource: "anisongdb" | "both" | "animethemesFirst" | "animethemes") =>
  db.insert(mediaLibrarySettings).values({ id: 1, libraryPaths: [], clipSource }).onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { clipSource } }).run();

const animeId = upsertAnime({ aniListId: 7, animethemesId: null, titleRomaji: "Show", titleEnglish: null, titleNative: null }).id;
const artistId = getOrCreateArtist("A").id;
for (const [title, themeSlot, localVideoPath] of [["Start", "OP1", "/a.webm"], ["End", "ED1", null]] as const) {
  const song = upsertSong({ animeId, artistId, title, themeSlot, animethemesThemeId: null });
  db.insert(card).values({ songId: song.id, localVideoPath, animethemesVideoUrl: "https://v.animethemes.moe/a.webm" }).run();
}

beforeEach(() => {
  anisong.mockReset().mockResolvedValue(null);
  animethemes.mockReset().mockResolvedValue(null);
  setClipSource("both");
});

it("marks what the library has, by title and only in the same show", () => {
  const theme = (song: string, slot: string) => ({ slot, song, artist: "", versions: [], match: null, slotMatters: false });
  const show = (aniListId: number, themes: ReturnType<typeof theme>[]) => ({ aniListId, title: "", year: null, current: false, themes });
  const marked = markLibrary([show(7, [theme("start", "OP2"), theme("End", "ED1"), theme("Other", "OP1")]), show(8, [theme("Start", "OP1")])]);
  expect(marked.map((entry) => entry.themes.map((row) => row.library))).toEqual([["saved", "linked", null], [null]]);
});

it("plays the library's own card without asking a site", async () => {
  expect(await findThemeSong(pick("Start"))).toMatchObject({ card: { songTitle: "Start" } });
  expect(anisong).not.toHaveBeenCalled();
});

it("says when adding would replace another song in the same slot", async () => {
  anisong.mockResolvedValue(clip("https://naedist.animemusicquiz.com/a.webm"));
  expect(await findThemeSong(pick("New"))).toMatchObject({ slotTakenBy: "Start", song: { themeSlot: "OP1", animeAniListId: 7 } });
  expect(await findThemeSong(pick("New", "OP2"))).toMatchObject({ slotTakenBy: null });
});

it("asks only the sites the Clip source setting allows, and the second when the first is down", async () => {
  anisong.mockRejectedValue(new Error("down"));
  animethemes.mockResolvedValue(clip("https://v.animethemes.moe/a.webm"));
  expect(await findThemeSong(pick("New"))).toHaveProperty("song");
  setClipSource("anisongdb");
  expect(await findThemeSong(pick("New"))).toEqual({ problem: expect.stringContaining("didn't answer") });
  anisong.mockResolvedValue(null);
  expect(await findThemeSong(pick("New"))).toEqual({ problem: expect.stringContaining("Clip source") });
  expect(animethemes).toHaveBeenCalledTimes(1);
});

it("asks the preferred site first", async () => {
  anisong.mockResolvedValue(clip("https://naedist.animemusicquiz.com/a.webm"));
  animethemes.mockResolvedValue(clip("https://v.animethemes.moe/a.webm"));
  setClipSource("animethemesFirst");
  expect(await findThemeSong(pick("New"))).toMatchObject({ song: { videoUrl: "https://v.animethemes.moe/a.webm" } });
  expect(anisong).not.toHaveBeenCalled();
  animethemes.mockResolvedValue(null);
  expect(await findThemeSong(pick("New"))).toMatchObject({ song: { videoUrl: "https://naedist.animemusicquiz.com/a.webm" } });
  setClipSource("animethemes");
  expect(await findThemeSong(pick("New"))).toHaveProperty("problem");
});

it("checks the picked row", () => {
  expect(parseThemePick({ aniListId: 7, slot: "OP1", song: "New" })).toEqual(pick("New"));
  for (const bad of [null, {}, { aniListId: 0, slot: "OP1", song: "New" }, { aniListId: 7, slot: "OP1", song: " " }, { aniListId: 7, slot: "OP1", song: "New", exactSlot: "x" }]) {
    expect(parseThemePick(bad)).toHaveProperty("error");
  }
});
