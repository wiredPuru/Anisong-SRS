import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { anime, artist, song, songLyrics } from "../db/schema.ts";
import { ProviderUnavailableError } from "../lib/graphql.ts";
import { getLrclibRecord, searchSongLyrics, type LrclibRecord } from "../lib/lrclib.ts";
import { downloadKaramoeAss, searchKaramoeTitles, type KaramoeRecord } from "../lib/karamoe.ts";
import { toRomaji } from "./furigana.ts";
import { OfflineModeError } from "./networkMode.ts";
import {
  chooseKaraokeVersion,
  chooseLyricsVersion,
  getSongLyrics,
  karamoeCheckedStamp,
  karaokeStoredValues,
  storedValues,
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
vi.mock("../lib/karamoe.ts", () => ({ searchKaramoeTitles: vi.fn(), downloadKaramoeAss: vi.fn() }));

const searchMock = vi.mocked(searchSongLyrics);
const getMock = vi.mocked(getLrclibRecord);
const romajiMock = vi.mocked(toRomaji);
const karaSearchMock = vi.mocked(searchKaramoeTitles);
const karaDownloadMock = vi.mocked(downloadKaramoeAss);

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
  karaSearchMock.mockReset().mockResolvedValue([]);
  karaDownloadMock.mockReset();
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

  it("accepts a kara.moe kid instead, but never both or a bad kid", () => {
    expect(parseLyricsVersionBody({ songId: 7, karamoeKid: "bd6c9fed" })).toEqual({ songId: 7, karamoeKid: "bd6c9fed" });
    expect(parseLyricsVersionBody({ songId: 7, karamoeKid: "a", lrclibId: 1 })).toHaveProperty("error");
    expect(parseLyricsVersionBody({ songId: 7, karamoeKid: "" })).toHaveProperty("error");
    expect(parseLyricsVersionBody({ songId: 7, karamoeKid: "  " })).toHaveProperty("error");
    expect(parseLyricsVersionBody({ songId: 7, karamoeKid: 5 })).toHaveProperty("error");
    expect(parseLyricsVersionBody({ songId: 7, karamoeKid: "x".repeat(65) })).toHaveProperty("error");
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
      source: "lrclib",
      lrclibId: 2,
      karamoeKid: null,
      durationSec: 91,
      offsetMs: 0,
      lines: [
        { timeMs: 1000, japanese: "強く", romaji: "romaji:強く", syllables: null },
        { timeMs: 5000, japanese: null, romaji: null, syllables: null },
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
    expect(reply?.lines[0]).toEqual({ timeMs: 1000, japanese: "強く", romaji: null, syllables: null });
  });
});

function storedRow() {
  return db.select().from(songLyrics).where(eq(songLyrics.songId, songId)).get();
}

describe("listLyricsVersions", () => {
  it("returns null for an unknown song", async () => {
    await expect(listLyricsVersions(songId + 100)).resolves.toBeNull();
  });

  it("ranks every usable LRCLIB version and names the one in use", async () => {
    searchMock.mockResolvedValue([
      version({ id: 1, trackName: "Homura" }),
      version({ id: 2, duration: 90 }),
      version({ id: 3, instrumental: true }),
    ]);
    await getSongLyrics(songId, 90);
    const listed = await listLyricsVersions(songId, 90);
    expect(listed).toMatchObject({
      lrclibStatus: "ok",
      karamoeStatus: "ok",
      currentSource: "lrclib",
      currentLrclibId: 2,
      currentKaramoeKid: null,
    });
    expect(listed?.versions).toEqual([
      { source: "lrclib", lrclibId: 2, trackName: "紅蓮華", artistName: "LiSA", durationSec: 90, synced: true, japanese: true, titleMatch: true },
      { source: "lrclib", lrclibId: 1, trackName: "Homura", artistName: "LiSA", durationSec: 238, synced: true, japanese: true, titleMatch: false },
    ]);
  });

  it("lists kara.moe karaokes for the song's anime first and names one in use", async () => {
    karaSearchMock.mockResolvedValue([
      karaokeRecord({ kid: "other", aniListIds: [999] }),
      karaokeRecord({ kid: "homura", titles: ["Homura"], durationSec: null }),
      karaokeRecord({ kid: "kid-1", singers: ["LiSA", "Guest"] }),
    ]);
    karaDownloadMock.mockResolvedValue(KARAOKE_ASS);
    searchMock.mockResolvedValue([version({ id: 2 })]);
    await getSongLyrics(songId, 90);
    const listed = await listLyricsVersions(songId, 90);
    expect(listed).toMatchObject({ currentSource: "karamoe", currentLrclibId: null, currentKaramoeKid: "kid-1" });
    expect(listed?.versions.map((entry) => entry.source)).toEqual(["karamoe", "karamoe", "lrclib"]);
    expect(listed?.versions[0]).toEqual({
      source: "karamoe",
      karamoeKid: "kid-1",
      trackName: "Gurenge",
      artistName: "LiSA, Guest",
      durationSec: 91,
      titleMatch: true,
    });
    expect(listed?.versions[1]).toMatchObject({ karamoeKid: "homura", durationSec: null, titleMatch: false });
  });

  it("names nothing in use for a song with no row", async () => {
    searchMock.mockResolvedValue([]);
    await expect(listLyricsVersions(songId)).resolves.toMatchObject({
      currentSource: null,
      currentLrclibId: null,
      currentKaramoeKid: null,
      versions: [],
    });
  });

  it("keeps one source's list when the other fails", async () => {
    karaSearchMock.mockRejectedValueOnce(new ProviderUnavailableError("kara.moe"));
    searchMock.mockResolvedValueOnce([version({ id: 2 })]);
    await expect(listLyricsVersions(songId)).resolves.toMatchObject({
      karamoeStatus: "unavailable",
      lrclibStatus: "ok",
      versions: [{ source: "lrclib", lrclibId: 2 }],
    });
    karaSearchMock.mockResolvedValueOnce([karaokeRecord({ kid: "kid-1" })]);
    searchMock.mockRejectedValueOnce(new ProviderUnavailableError("LRCLIB"));
    await expect(listLyricsVersions(songId)).resolves.toMatchObject({
      karamoeStatus: "ok",
      lrclibStatus: "unavailable",
      versions: [{ source: "karamoe", karamoeKid: "kid-1" }],
    });
  });

  it("reports offline for both sources", async () => {
    karaSearchMock.mockRejectedValueOnce(new OfflineModeError());
    searchMock.mockRejectedValueOnce(new OfflineModeError());
    await expect(listLyricsVersions(songId)).resolves.toMatchObject({ karamoeStatus: "offline", lrclibStatus: "offline", versions: [] });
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
    expect(outcome.kind === "ok" && outcome.reply.lines[0]).toEqual({ timeMs: 2000, japanese: "弱く", romaji: "romaji:弱く", syllables: null });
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

describe("chooseKaraokeVersion", () => {
  beforeEach(async () => {
    searchMock.mockResolvedValue([version({ id: 10 })]);
    await getSongLyrics(songId);
    await setLyricsOffset(songId, 1500);
    karaSearchMock.mockReset().mockResolvedValue([karaokeRecord(), karaokeRecord({ kid: "other-show", aniListIds: [999] })]);
  });

  it("moves an LRCLIB song to kara.moe with the offset reset", async () => {
    karaDownloadMock.mockResolvedValueOnce(KARAOKE_ASS);
    const outcome = await chooseKaraokeVersion(songId, "bd6c9fed");
    expect(karaDownloadMock).toHaveBeenCalledWith("bd6c9fed.ass");
    expect(outcome).toMatchObject({ kind: "ok", reply: { source: "karamoe", karamoeKid: "bd6c9fed", lrclibId: null, offsetMs: 0, status: "synced" } });
    expect(outcome.kind === "ok" && outcome.reply.lines[0]?.syllables?.[0]).toEqual({ text: "tsu", startMs: 1160, durationMs: 360 });
    expect(storedRow()).toMatchObject({ source: "karamoe", lrclibId: null, syncedLyrics: null, offsetMs: 0 });
    expect(storedRow()?.karamoeCheckedAt).not.toBeNull();
  });

  it("refuses a kid outside the song's anime or one kara.moe did not return", async () => {
    await expect(chooseKaraokeVersion(songId, "other-show")).resolves.toEqual({ kind: "versionNotFound" });
    await expect(chooseKaraokeVersion(songId, "missing")).resolves.toEqual({ kind: "versionNotFound" });
    expect(karaDownloadMock).not.toHaveBeenCalled();
    expect(storedRow()).toMatchObject({ source: "lrclib", lrclibId: 10, offsetMs: 1500 });
  });

  it("refuses a file that is gone or has no karaoke lines", async () => {
    karaDownloadMock.mockResolvedValueOnce(null);
    await expect(chooseKaraokeVersion(songId, "bd6c9fed")).resolves.toEqual({ kind: "versionNotFound" });
    karaDownloadMock.mockResolvedValueOnce("[Events]\n");
    await expect(chooseKaraokeVersion(songId, "bd6c9fed")).resolves.toEqual({ kind: "versionNotFound" });
    expect(storedRow()).toMatchObject({ source: "lrclib", lrclibId: 10 });
  });

  it("leaves the row alone offline or in an outage", async () => {
    karaSearchMock.mockRejectedValueOnce(new OfflineModeError());
    await expect(chooseKaraokeVersion(songId, "bd6c9fed")).resolves.toEqual({ kind: "offline" });
    karaDownloadMock.mockRejectedValueOnce(new ProviderUnavailableError("kara.moe"));
    await expect(chooseKaraokeVersion(songId, "bd6c9fed")).resolves.toEqual({ kind: "unavailable" });
    expect(storedRow()).toMatchObject({ source: "lrclib", lrclibId: 10, offsetMs: 1500 });
  });

  it("refuses an unknown song", async () => {
    await expect(chooseKaraokeVersion(songId + 100, "bd6c9fed")).resolves.toEqual({ kind: "songNotFound" });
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

const KARAOKE_ASS = [
  "[Events]",
  "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  "Comment: 0,0:00:01.16,0:00:07.54,Default,,0,0,0,karaoke,{\\k36}tsu{\\k34}yo{\\k108}ku",
].join("\n");

function karaokeRecord(overrides: Partial<KaramoeRecord> = {}): KaramoeRecord {
  return {
    kid: "bd6c9fed",
    titles: ["Gurenge", "紅蓮華"],
    songTypes: ["OP"],
    aniListIds: [1],
    singers: ["LiSA"],
    durationSec: 91,
    lyricsFile: "bd6c9fed.ass",
    ...overrides,
  };
}

describe("stored values", () => {
  it("writes an LRCLIB pick with the kara.moe columns cleared", () => {
    expect(storedValues(version({ id: 4, duration: 90 }))).toEqual({
      source: "lrclib",
      lrclibId: 4,
      syncedLyrics: "[00:01.00] 強く\n[00:05.00]",
      plainLyrics: "強く",
      duration: 90,
      karamoeKid: null,
      karaokeAss: null,
    });
    expect(storedValues(null)).toMatchObject({ source: "lrclib", lrclibId: null, syncedLyrics: null, duration: null });
  });

  it("writes a kara.moe pick with the LRCLIB columns cleared and the offset reset", () => {
    const at = new Date("2026-11-29T12:00:00Z");
    expect(karaokeStoredValues(karaokeRecord({ durationSec: null }), "ass", at)).toEqual({
      source: "karamoe",
      lrclibId: null,
      syncedLyrics: null,
      plainLyrics: null,
      duration: null,
      karamoeKid: "bd6c9fed",
      karaokeAss: "ass",
      offsetMs: 0,
      karamoeCheckedAt: at,
    });
    expect(karamoeCheckedStamp(at)).toEqual({ karamoeCheckedAt: at });
  });

  it("serves a stored kara.moe row from its .ass with syllables", async () => {
    const at = new Date(1_700_000_000_000);
    db.insert(songLyrics).values({ songId, ...karaokeStoredValues(karaokeRecord(), KARAOKE_ASS, at), offsetMs: 500 }).run();
    const reply = await getSongLyrics(songId);
    expect(reply).toMatchObject({ status: "synced", source: "karamoe", lrclibId: null, karamoeKid: "bd6c9fed", durationSec: 91, offsetMs: 500 });
    expect(reply?.lines[0]).toEqual({
      timeMs: 1160,
      japanese: null,
      romaji: "tsuyoku",
      syllables: [
        { text: "tsu", startMs: 1160, durationMs: 360 },
        { text: "yo", startMs: 1520, durationMs: 340 },
        { text: "ku", startMs: 1860, durationMs: 1080 },
      ],
    });
    expect(reply?.lines[1]).toEqual({ timeMs: 7540, japanese: null, romaji: null, syllables: null });
    expect(romajiMock).not.toHaveBeenCalled();
  });

  it("reports a stored kara.moe row whose file has no lines as none", async () => {
    db.insert(songLyrics).values({ songId, ...karaokeStoredValues(karaokeRecord(), "garbage", new Date()) }).run();
    await expect(getSongLyrics(songId)).resolves.toMatchObject({ status: "none", source: "karamoe", lines: [] });
  });
});

describe("getSongLyrics with kara.moe", () => {
  it("stores a kara.moe match without asking LRCLIB and answers later calls from the cache", async () => {
    karaSearchMock.mockResolvedValue([karaokeRecord({ kid: "other", aniListIds: [2] }), karaokeRecord()]);
    karaDownloadMock.mockResolvedValue(KARAOKE_ASS);
    const reply = await getSongLyrics(songId, 90);
    expect(karaSearchMock).toHaveBeenCalledWith(["Gurenge", "紅蓮華"]);
    expect(karaDownloadMock).toHaveBeenCalledWith("bd6c9fed.ass");
    expect(searchMock).not.toHaveBeenCalled();
    expect(reply).toMatchObject({ status: "synced", source: "karamoe", karamoeKid: "bd6c9fed", durationSec: 91, offsetMs: 0 });
    expect(reply?.lines[0]?.syllables?.[0]).toEqual({ text: "tsu", startMs: 1160, durationMs: 360 });
    expect(storedRow()?.karamoeCheckedAt).toBeInstanceOf(Date);
    await expect(getSongLyrics(songId)).resolves.toEqual(reply);
    expect(karaSearchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to LRCLIB when kara.moe has no match, and stamps the check", async () => {
    karaSearchMock.mockResolvedValue([karaokeRecord({ songTypes: ["ED"] })]);
    searchMock.mockResolvedValue([version({ id: 5 })]);
    await expect(getSongLyrics(songId)).resolves.toMatchObject({ source: "lrclib", lrclibId: 5 });
    expect(karaDownloadMock).not.toHaveBeenCalled();
    expect(storedRow()?.karamoeCheckedAt).toBeInstanceOf(Date);
    await getSongLyrics(songId);
    expect(karaSearchMock).toHaveBeenCalledTimes(1);
  });

  it("treats a missing or empty karaoke file as no match", async () => {
    karaSearchMock.mockResolvedValue([karaokeRecord()]);
    karaDownloadMock.mockResolvedValueOnce(null);
    searchMock.mockResolvedValue([version({ id: 5 })]);
    await expect(getSongLyrics(songId)).resolves.toMatchObject({ source: "lrclib", lrclibId: 5 });
    db.delete(songLyrics).run();
    karaDownloadMock.mockResolvedValueOnce("[Events]");
    await expect(getSongLyrics(songId)).resolves.toMatchObject({ source: "lrclib", lrclibId: 5 });
    expect(storedRow()?.karamoeCheckedAt).toBeInstanceOf(Date);
  });

  it("falls back to LRCLIB when kara.moe is down and asks it again next time", async () => {
    karaSearchMock.mockRejectedValueOnce(new ProviderUnavailableError("kara.moe"));
    searchMock.mockResolvedValue([version({ id: 5 })]);
    await expect(getSongLyrics(songId)).resolves.toMatchObject({ source: "lrclib", lrclibId: 5 });
    expect(storedRow()?.karamoeCheckedAt).toBeNull();
    karaSearchMock.mockResolvedValueOnce([karaokeRecord()]);
    karaDownloadMock.mockResolvedValueOnce(KARAOKE_ASS);
    await expect(getSongLyrics(songId)).resolves.toMatchObject({ source: "karamoe" });
  });

  it("reports offline when both sources are unreachable, without caching", async () => {
    karaSearchMock.mockRejectedValue(new OfflineModeError());
    searchMock.mockRejectedValue(new OfflineModeError());
    await expect(getSongLyrics(songId)).resolves.toMatchObject({ status: "offline", lines: [] });
    expect(db.select().from(songLyrics).all()).toEqual([]);
  });

  it("upgrades a row cached before kara.moe, resetting its offset", async () => {
    db.insert(songLyrics).values({ songId, ...storedValues(version({ id: 10 })), offsetMs: 1500 }).run();
    karaSearchMock.mockResolvedValue([karaokeRecord()]);
    karaDownloadMock.mockResolvedValue(KARAOKE_ASS);
    await expect(getSongLyrics(songId)).resolves.toMatchObject({ source: "karamoe", offsetMs: 0, lrclibId: null });
    expect(storedRow()).toMatchObject({ source: "karamoe", lrclibId: null, syncedLyrics: null, offsetMs: 0 });
  });

  it("only stamps a row cached before kara.moe when there is no match", async () => {
    db.insert(songLyrics).values({ songId, ...storedValues(version({ id: 10 })), offsetMs: 1500 }).run();
    await expect(getSongLyrics(songId)).resolves.toMatchObject({ source: "lrclib", lrclibId: 10, offsetMs: 1500 });
    expect(storedRow()?.karamoeCheckedAt).toBeInstanceOf(Date);
    expect(searchMock).not.toHaveBeenCalled();
  });

  it("serves a row cached before kara.moe unchanged while kara.moe is unreachable", async () => {
    db.insert(songLyrics).values({ songId, ...storedValues(version({ id: 10 })) }).run();
    karaSearchMock.mockRejectedValue(new OfflineModeError());
    await expect(getSongLyrics(songId)).resolves.toMatchObject({ source: "lrclib", lrclibId: 10 });
    expect(storedRow()?.karamoeCheckedAt).toBeNull();
  });

  it("keeps a song on LRCLIB once the user chooses an LRCLIB version", async () => {
    karaSearchMock.mockResolvedValue([karaokeRecord()]);
    karaDownloadMock.mockResolvedValue(KARAOKE_ASS);
    await getSongLyrics(songId);
    getMock.mockResolvedValueOnce(version({ id: 20 }));
    await expect(chooseLyricsVersion(songId, 20)).resolves.toMatchObject({ kind: "ok", reply: { source: "lrclib", lrclibId: 20, karamoeKid: null } });
    expect(storedRow()).toMatchObject({ source: "lrclib", karamoeKid: null, karaokeAss: null });
    await expect(getSongLyrics(songId)).resolves.toMatchObject({ source: "lrclib", lrclibId: 20 });
    expect(karaSearchMock).toHaveBeenCalledTimes(1);
  });
});
