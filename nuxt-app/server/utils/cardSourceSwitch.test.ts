import { beforeEach, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { card, mediaLibrarySettings } from "../db/schema.ts";
import { nextAmqServer, switchCardSource } from "./cardSourceSwitch.ts";
import { getOrCreateArtist, upsertAnime, upsertSong } from "./lookup.ts";
import { fromAnimeThemes, fromAnisongDb } from "./partyHistoryAdd.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});
vi.mock("./partyHistoryAdd.ts", () => ({ fromAnisongDb: vi.fn(), fromAnimeThemes: vi.fn() }));

const AMQ = "https://naedist.animemusicquiz.com/a.webm";
const THEMES = "https://v.animethemes.moe/a.webm";
const found = (videoUrl: string) => ({
  fixedClip: false,
  catalog: { annSongId: 1, themeSlot: "OP1", songTitle: "Start", artistName: "A", animeEnglish: "Show", animeRomaji: "Show", videoUrl, audioUrl: null, aniListId: 7 },
});
const setClipSource = (clipSource: "anisongdb" | "both" | "animethemesFirst") =>
  db.insert(mediaLibrarySettings).values({ id: 1, libraryPaths: [], clipSource }).onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { clipSource } }).run();

const animeId = upsertAnime({ aniListId: 7, animethemesId: null, titleRomaji: "Show", titleEnglish: null, titleNative: null }).id;
const songId = upsertSong({ animeId, artistId: getOrCreateArtist("A").id, title: "Start", themeSlot: "OP1", animethemesThemeId: null }).id;
const id = db.insert(card).values({ songId, animethemesVideoUrl: AMQ, animethemesAudioUrl: "https://naedist.animemusicquiz.com/a.mp3" }).returning().get().id;

beforeEach(() => {
  vi.mocked(fromAnisongDb).mockReset().mockResolvedValue(found(AMQ));
  vi.mocked(fromAnimeThemes).mockReset().mockResolvedValue(found(THEMES));
  setClipSource("both");
});

it.each(["both", "animethemesFirst"] as const)("goes to the other site and back under %s, keeping a kind the other site lacks", async (source) => {
  setClipSource(source);
  expect(await switchCardSource(id)).toMatchObject({ card: { animethemesVideoUrl: THEMES, animethemesAudioUrl: expect.stringContaining("a.mp3") } });
  expect(await switchCardSource(id)).toMatchObject({ card: { animethemesVideoUrl: AMQ } });
});

it("tries another AMQ server when the other site has nothing, is down, or is not allowed", async () => {
  vi.mocked(fromAnimeThemes).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("429"));
  const server = async () => {
    const result = await switchCardSource(id);
    return "card" in result && [new URL(result.card.animethemesVideoUrl!).hostname.split(".")[0], result.note];
  };
  expect(await server()).toEqual(["nawdist", "AnimeThemes.moe doesn't have this song. Trying another AnisongDB server."]);
  expect(await server()).toEqual(["eudist", expect.stringContaining("didn't answer")]);
  setClipSource("anisongdb");
  expect(await server()).toEqual(["naedist", expect.stringContaining("Clip source")]);
  expect(nextAmqServer(THEMES)).toBeNull();
});

it("says why an AnimeThemes clip has nowhere else to go", async () => {
  await switchCardSource(id);
  vi.mocked(fromAnisongDb).mockResolvedValue(null);
  expect(await switchCardSource(id)).toEqual({ problem: "AnisongDB doesn't have this song." });
  expect(db.select().from(card).get()?.animethemesVideoUrl).toBe(THEMES);
});
