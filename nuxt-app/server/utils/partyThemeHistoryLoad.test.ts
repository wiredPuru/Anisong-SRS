import { eq } from "drizzle-orm";
import { beforeEach, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { mediaLibrarySettings, seriesThemes } from "../db/schema.ts";
import { fetchSeriesThemesByAniListIds } from "../lib/animethemes.ts";
import { loadSeriesShows, savedSeries } from "./partyThemeHistoryLoad.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});
vi.mock("../lib/anilist.ts", () => ({ fetchAnimeFamily: async () => [] }));
vi.mock("../lib/anisongdb.ts", () => ({ fetchSongsByMalIds: async () => [], toThemeSlot: () => null }));
vi.mock("../lib/animethemes.ts", () => ({ fetchSeriesThemesByAniListIds: vi.fn() }));

const site = vi.mocked(fetchSeriesThemesByAniListIds);
const series = (...songs: string[]) => [{ aniListIds: [7], title: "Show", year: 2020, themes: songs.map((title, i) => ({ slot: `OP${i + 1}`, titles: [title], artist: "A", versions: [] })) }];
const songsOf = ({ shows }: { shows: ReturnType<typeof series> }) => shows.flatMap((show) => show.themes.map((theme) => theme.titles[0]));
const age = (days: number) => db.update(seriesThemes).set({ fetchedAt: new Date(Date.now() - days * 86_400_000) }).where(eq(seriesThemes.aniListId, 7)).run();

beforeEach(() => {
  site.mockReset();
  db.delete(seriesThemes).run();
  db.delete(mediaLibrarySettings).run();
});

it("reads only local records for AMQ scoring, even when missing or stale", async () => {
  expect(savedSeries(7)).toBeUndefined();
  expect(site).not.toHaveBeenCalled();
  site.mockResolvedValue(series("One"));
  await loadSeriesShows(7);
  age(45);
  expect(savedSeries(7)?.shows).toEqual(series("One"));
  expect(site).toHaveBeenCalledTimes(1);
});

it("asks the sites once, then answers from the database, offline too", async () => {
  site.mockResolvedValue(series("One"));
  await loadSeriesShows(7);
  db.insert(mediaLibrarySettings).values({ id: 1, libraryPaths: [], offlineMode: true }).run();
  expect(songsOf(await loadSeriesShows(7))).toEqual(["One"]);
  expect(site).toHaveBeenCalledTimes(1);
});

it("answers an old list at once and looks it up again behind it", async () => {
  site.mockResolvedValueOnce(series("One")).mockResolvedValueOnce(series("One", "Two"));
  await loadSeriesShows(7);
  age(29);
  await loadSeriesShows(7);
  expect(site).toHaveBeenCalledTimes(1);
  age(31);
  expect(songsOf(await loadSeriesShows(7))).toEqual(["One"]);
  await vi.waitFor(async () => expect(songsOf(await loadSeriesShows(7))).toEqual(["One", "Two"]));
  expect(site).toHaveBeenCalledTimes(2);
});

it("keeps a whole list when a site does not answer, and asks at once when told to", async () => {
  site.mockResolvedValueOnce(series("One")).mockRejectedValueOnce(new Error("429")).mockResolvedValueOnce(series("New"));
  await loadSeriesShows(7);
  expect(await loadSeriesShows(7, true)).toMatchObject({ complete: true });
  expect(songsOf(await loadSeriesShows(7, true))).toEqual(["New"]);
});

it("saves an incomplete list, and tries it again after a few hours", async () => {
  site.mockRejectedValueOnce(new Error("429")).mockResolvedValue(series("One"));
  expect((await loadSeriesShows(7)).complete).toBe(false);
  expect((await loadSeriesShows(7)).complete).toBe(false);
  expect(site).toHaveBeenCalledTimes(1);
  age(1);
  await loadSeriesShows(7);
  await vi.waitFor(async () => expect((await loadSeriesShows(7)).complete).toBe(true));
});
