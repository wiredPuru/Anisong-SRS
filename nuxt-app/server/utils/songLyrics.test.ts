import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { anime, artist, song, songLyrics } from "../db/schema.ts";
import { ProviderUnavailableError } from "../lib/graphql.ts";
import { getLrclibRecord, searchSongLyrics, type LrclibRecord } from "../lib/lrclib.ts";
import { toRomaji } from "./furigana.ts";
import { OfflineModeError } from "./networkMode.ts";
import {
  chooseLyricsVersion,
  getSongLyrics,
  listLyricsVersions,
  parseLyricsOffsetBody,
  parseLyricsQuery,
  parseLyricsVersionBody,
  setLyricsOffset,
} from "./songLyrics.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

vi.mock("../lib/lrclib.ts", () => ({ searchSongLyrics: vi.fn(), getLrclibRecord: vi.fn() }));
vi.mock("./furigana.ts", () => ({ toRomaji: vi.fn() }));

const searchMock = vi.mocked(searchSongLyrics);
const getMock = vi.mocked(getLrclibRecord);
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
  getMock.mockReset();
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

describe("parseLyricsVersionBody", () => {
  it("accepts a positive lrclibId or null", () => {
    expect(parseLyricsVersionBody({ songId: 7, lrclibId: 12 })).toEqual({ songId: 7, lrclibId: 12 });
    expect(parseLyricsVersionBody({ songId: 7, lrclibId: null })).toEqual({ songId: 7, lrclibId: null });
  });

  it("rejects missing or malformed fields", () => {
    expect(parseLyricsVersionBody(null)).toHaveProperty("error");
    expect(parseLyricsVersionBody({ lrclibId: 1 })).toHaveProperty("error");
    expect(parseLyricsVersionBody({ songId: "7", lrclibId: 1 })).toHaveProperty("error");
    expect(parseLyricsVersionBody({ songId: 7 })).toHaveProperty("error");
    expect(parseLyricsVersionBody({ songId: 7, lrclibId: 0 })).toHaveProperty("error");
    expect(parseLyricsVersionBody({ songId: 7, lrclibId: 1.5 })).toHaveProperty("error");
  });
});

describe("parseLyricsOffsetBody", () => {
  it("accepts half-second steps within 30 seconds either way", () => {
    expect(parseLyricsOffsetBody({ songId: 7, offsetMs: 0 })).toEqual({ songId: 7, offsetMs: 0 });
    expect(parseLyricsOffsetBody({ songId: 7, offsetMs: -1500 })).toEqual({ songId: 7, offsetMs: -1500 });
    expect(parseLyricsOffsetBody({ songId: 7, offsetMs: 30000 })).toEqual({ songId: 7, offsetMs: 30000 });
  });

  it("rejects other values", () => {
    expect(parseLyricsOffsetBody({ songId: 7, offsetMs: 250 })).toHaveProperty("error");
    expect(parseLyricsOffsetBody({ songId: 7, offsetMs: 30500 })).toHaveProperty("error");
    expect(parseLyricsOffsetBody({ songId: 7, offsetMs: 0.5 })).toHaveProperty("error");
    expect(parseLyricsOffsetBody({ songId: 7, offsetMs: "500" })).toHaveProperty("error");
    expect(parseLyricsOffsetBody({ songId: 7 })).toHaveProperty("error");
    expect(parseLyricsOffsetBody({ offsetMs: 500 })).toHaveProperty("error");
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

function storedRow() {
  return db.select().from(songLyrics).where(eq(songLyrics.songId, songId)).get();
}

describe("listLyricsVersions", () => {
  it("returns null for an unknown song", async () => {
    await expect(listLyricsVersions(songId + 100)).resolves.toBeNull();
  });

  it("ranks every usable version and names the one in use", async () => {
    searchMock.mockResolvedValue([
      version({ id: 1, trackName: "Homura" }),
      version({ id: 2, duration: 90 }),
      version({ id: 3, instrumental: true }),
    ]);
    await getSongLyrics(songId, 90);
    const listed = await listLyricsVersions(songId, 90);
    expect(listed?.status).toBe("ok");
    expect(listed?.currentLrclibId).toBe(2);
    expect(listed?.versions).toEqual([
      { lrclibId: 2, trackName: "紅蓮華", artistName: "LiSA", durationSec: 90, synced: true, japanese: true, titleMatch: true },
      { lrclibId: 1, trackName: "Homura", artistName: "LiSA", durationSec: 238, synced: true, japanese: true, titleMatch: false },
    ]);
  });

  it("reports offline and provider failures as statuses", async () => {
    searchMock.mockRejectedValueOnce(new OfflineModeError());
    await expect(listLyricsVersions(songId)).resolves.toMatchObject({ status: "offline", versions: [] });
    searchMock.mockRejectedValueOnce(new ProviderUnavailableError("LRCLIB"));
    await expect(listLyricsVersions(songId)).resolves.toMatchObject({ status: "unavailable", currentLrclibId: null });
  });
});

describe("chooseLyricsVersion", () => {
  beforeEach(async () => {
    searchMock.mockResolvedValue([version({ id: 10 })]);
    await getSongLyrics(songId);
    await setLyricsOffset(songId, 1500);
  });

  it("overwrites the row, resets the offset, and rebuilds the reply", async () => {
    getMock.mockResolvedValueOnce(version({ id: 20, duration: 90, syncedLyrics: "[00:02.00] 弱く" }));
    const outcome = await chooseLyricsVersion(songId, 20);
    expect(getMock).toHaveBeenCalledWith(20);
    expect(outcome).toMatchObject({ kind: "ok", reply: { lrclibId: 20, offsetMs: 0, durationSec: 90, status: "synced" } });
    expect(outcome.kind === "ok" && outcome.reply.lines[0]).toEqual({ timeMs: 2000, japanese: "弱く", romaji: "romaji:弱く" });
    expect(storedRow()).toMatchObject({ lrclibId: 20, offsetMs: 0, syncedLyrics: "[00:02.00] 弱く" });
  });

  it("inserts a row for a song that had none", async () => {
    db.delete(songLyrics).run();
    getMock.mockResolvedValueOnce(version({ id: 30 }));
    await expect(chooseLyricsVersion(songId, 30)).resolves.toMatchObject({ kind: "ok", reply: { lrclibId: 30 } });
    expect(storedRow()?.lrclibId).toBe(30);
  });

  it("stores none found for a null id without asking LRCLIB", async () => {
    await expect(chooseLyricsVersion(songId, null)).resolves.toMatchObject({ kind: "ok", reply: { status: "none", lrclibId: null, offsetMs: 0 } });
    expect(getMock).not.toHaveBeenCalled();
    expect(storedRow()).toMatchObject({ lrclibId: null, syncedLyrics: null, plainLyrics: null });
  });

  it("leaves the row alone for an unknown version, offline, or an outage", async () => {
    getMock.mockResolvedValueOnce(null);
    await expect(chooseLyricsVersion(songId, 99)).resolves.toEqual({ kind: "versionNotFound" });
    getMock.mockRejectedValueOnce(new OfflineModeError());
    await expect(chooseLyricsVersion(songId, 99)).resolves.toEqual({ kind: "offline" });
    getMock.mockRejectedValueOnce(new ProviderUnavailableError("LRCLIB"));
    await expect(chooseLyricsVersion(songId, 99)).resolves.toEqual({ kind: "unavailable" });
    expect(storedRow()).toMatchObject({ lrclibId: 10, offsetMs: 1500 });
  });

  it("refuses an unknown song", async () => {
    await expect(chooseLyricsVersion(songId + 100, 20)).resolves.toEqual({ kind: "songNotFound" });
  });
});

describe("setLyricsOffset", () => {
  it("changes only the offset", async () => {
    searchMock.mockResolvedValue([version({ id: 10 })]);
    await getSongLyrics(songId);
    const before = storedRow();
    await expect(setLyricsOffset(songId, -500)).resolves.toMatchObject({ offsetMs: -500, lrclibId: 10 });
    expect(storedRow()).toEqual({ ...before, offsetMs: -500 });
  });

  it("returns null when the song has no lyrics row", async () => {
    await expect(setLyricsOffset(songId, 500)).resolves.toBeNull();
  });
});
