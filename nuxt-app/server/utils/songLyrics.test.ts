import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { anime, artist, song, songLyrics } from "../db/schema.ts";
import { ProviderUnavailableError } from "../lib/graphql.ts";
import { searchSongLyrics, type LrclibRecord } from "../lib/lrclib.ts";
import { toRomaji } from "./furigana.ts";
import { OfflineModeError } from "./networkMode.ts";
import { getSongLyrics, parseLyricsQuery } from "./songLyrics.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

vi.mock("../lib/lrclib.ts", () => ({ searchSongLyrics: vi.fn() }));
vi.mock("./furigana.ts", () => ({ toRomaji: vi.fn() }));

const searchMock = vi.mocked(searchSongLyrics);
const romajiMock = vi.mocked(toRomaji);

function version(overrides: Partial<LrclibRecord>): LrclibRecord {
  return {
    id: 10,
    trackName: "紅蓮華",
    artistName: "LiSA",
    duration: 238,
    instrumental: false,
    plainLyrics: "強く",
    syncedLyrics: "[00:01.00] 強く\n[00:05.00]",
    ...overrides,
  };
}

let songId: number;

beforeEach(() => {
  db.delete(songLyrics).run();
  db.delete(song).run();
  db.delete(artist).run();
  db.delete(anime).run();
  const animeRow = db
    .insert(anime)
    .values({ aniListId: 1, titleEnglish: "Demon Slayer", titleRomaji: "Kimetsu no Yaiba", titleNative: "鬼滅の刃" })
    .returning()
    .get();
  const artistRow = db.insert(artist).values({ name: "LiSA" }).returning().get();
  songId = db
    .insert(song)
    .values({ animeId: animeRow.id, artistId: artistRow.id, title: "Gurenge", titleNative: "紅蓮華", themeSlot: "OP1" })
    .returning()
    .get().id;
  searchMock.mockReset();
  romajiMock.mockReset().mockImplementation(async (text) => `romaji:${text}`);
});

describe("parseLyricsQuery", () => {
  it("requires a positive integer songId", () => {
    expect(parseLyricsQuery({})).toHaveProperty("error");
    expect(parseLyricsQuery({ songId: "abc" })).toHaveProperty("error");
    expect(parseLyricsQuery({ songId: "0" })).toHaveProperty("error");
    expect(parseLyricsQuery({ songId: "1.5" })).toHaveProperty("error");
    expect(parseLyricsQuery({ songId: ["1", "2"] })).toHaveProperty("error");
    expect(parseLyricsQuery({ songId: "7" })).toEqual({ songId: 7 });
  });

  it("keeps a sensible clip duration and ignores anything else", () => {
    expect(parseLyricsQuery({ songId: "7", duration: "89.5" })).toEqual({ songId: 7, clipDurationSec: 89.5 });
    expect(parseLyricsQuery({ songId: "7", duration: "-1" })).toEqual({ songId: 7 });
    expect(parseLyricsQuery({ songId: "7", duration: "x" })).toEqual({ songId: 7 });
    expect(parseLyricsQuery({ songId: "7", duration: "99999" })).toEqual({ songId: 7 });
  });
});

describe("getSongLyrics", () => {
  it("returns null for a song that does not exist", async () => {
    await expect(getSongLyrics(songId + 100)).resolves.toBeNull();
    expect(searchMock).not.toHaveBeenCalled();
  });

  it("searches both titles, stores the pick, and serves the next call from the cache", async () => {
    searchMock.mockResolvedValue([version({ id: 1, duration: 238 }), version({ id: 2, duration: 91 })]);
    const first = await getSongLyrics(songId, 90);
    expect(searchMock).toHaveBeenCalledWith(["Gurenge", "紅蓮華"], "LiSA");
    expect(first).toEqual({
      songId,
      status: "synced",
      lrclibId: 2,
      durationSec: 91,
      offsetMs: 0,
      lines: [
        { timeMs: 1000, japanese: "強く", romaji: "romaji:強く" },
        { timeMs: 5000, japanese: null, romaji: null },
      ],
    });
    await expect(getSongLyrics(songId)).resolves.toEqual(first);
    expect(searchMock).toHaveBeenCalledTimes(1);
  });

  it("serves plain lyrics when no version is synced", async () => {
    searchMock.mockResolvedValue([version({ syncedLyrics: null, plainLyrics: "強く\n弱く" })]);
    const reply = await getSongLyrics(songId);
    expect(reply?.status).toBe("plain");
    expect(reply?.lines.map((line) => line.timeMs)).toEqual([null, null]);
  });

  it("stores a none-found row and does not search again", async () => {
    searchMock.mockResolvedValue([version({ trackName: "Homura" })]);
    const reply = await getSongLyrics(songId);
    expect(reply).toMatchObject({ status: "none", lrclibId: null, lines: [] });
    expect(db.select().from(songLyrics).all()).toHaveLength(1);
    await getSongLyrics(songId);
    expect(searchMock).toHaveBeenCalledTimes(1);
  });

  it("reports offline and provider failures without caching them", async () => {
    searchMock.mockRejectedValueOnce(new OfflineModeError());
    await expect(getSongLyrics(songId)).resolves.toMatchObject({ status: "offline", lines: [] });
    searchMock.mockRejectedValueOnce(new ProviderUnavailableError("LRCLIB"));
    await expect(getSongLyrics(songId)).resolves.toMatchObject({ status: "unavailable", lines: [] });
    expect(db.select().from(songLyrics).all()).toEqual([]);
  });

  it("keeps the lyrics when romaji conversion fails", async () => {
    searchMock.mockResolvedValue([version({})]);
    romajiMock.mockRejectedValue(new Error("kuromoji missing"));
    const reply = await getSongLyrics(songId);
    expect(reply?.lines[0]).toEqual({ timeMs: 1000, japanese: "強く", romaji: null });
  });
});
