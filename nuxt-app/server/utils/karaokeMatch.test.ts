import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { toKaramoeRecord, type KaramoeRecord } from "../lib/karamoe.ts";
import { foldTitle, pickKaraoke, rankKaraokeVersions } from "./karaokeMatch.ts";

const reply = JSON.parse(readFileSync(fileURLToPath(new URL("../lib/fixtures/karamoe-search.json", import.meta.url)), "utf8"));
const records = (reply.content as unknown[]).map(toKaramoeRecord).filter((record): record is KaramoeRecord => record !== null);

function record(kid: string, overrides: Partial<KaramoeRecord> = {}): KaramoeRecord {
  return {
    kid,
    titles: ["Gurenge"],
    songTypes: ["OP"],
    aniListIds: [101922],
    singers: [],
    durationSec: 91,
    lyricsFile: `${kid}.ass`,
    ...overrides,
  };
}

describe("foldTitle", () => {
  it("folds Latin accents and long vowels but keeps kana voicing", () => {
    expect(foldTitle("Kamado Tanjirô no Uta")).toBe(foldTitle("Kamado Tanjirou no Uta"));
    expect(foldTitle("Ryū")).toBe(foldTitle("Ryuu"));
    expect(foldTitle("が")).not.toBe(foldTitle("か"));
  });
});

describe("pickKaraoke", () => {
  it("finds a song by AniList id, type and romaji or native title", () => {
    const byRomaji = pickKaraoke(records, { aniListId: 101922, slotType: "OP", titles: ["Gurenge", ""] });
    expect(byRomaji?.kid).toBe("bd6c9fed-ae4a-4eef-8e7b-47e4097f45ef");
    const byNative = pickKaraoke(records, { aniListId: 101922, slotType: "OP", titles: ["", "紅蓮華"] });
    expect(byNative?.kid).toBe("bd6c9fed-ae4a-4eef-8e7b-47e4097f45ef");
  });

  it("tells the ED and the insert of the same song apart by type", () => {
    const titles = ["Kamado Tanjirou no Uta"];
    expect(pickKaraoke(records, { aniListId: 101922, slotType: "ED", titles })?.kid).toMatch(/^b0ce7974/);
    expect(pickKaraoke(records, { aniListId: 101922, slotType: "IN", titles })?.kid).toMatch(/^b0a25e7f/);
  });

  it("rejects another show, another type, another title, or no type", () => {
    expect(pickKaraoke(records, { aniListId: 1, slotType: "OP", titles: ["Gurenge"] })).toBeNull();
    expect(pickKaraoke(records, { aniListId: 101922, slotType: "ED", titles: ["Gurenge"] })).toBeNull();
    expect(pickKaraoke(records, { aniListId: 101922, slotType: "OP", titles: ["Homura"] })).toBeNull();
    expect(pickKaraoke(records, { aniListId: 101922, slotType: null, titles: ["Gurenge"] })).toBeNull();
    expect(pickKaraoke(records, { aniListId: 101922, slotType: "OP", titles: ["", " "] })).toBeNull();
  });

  it("skips a record with no lyrics file", () => {
    const list = [record("a", { lyricsFile: null }), record("b")];
    expect(pickKaraoke(list, { aniListId: 101922, slotType: "OP", titles: ["Gurenge"] })?.kid).toBe("b");
  });

  it("prefers the length closest to the clip, else kara.moe's order", () => {
    const list = [record("full", { durationSec: 240 }), record("tv", { durationSec: 89 }), record("none", { durationSec: null })];
    const target = { aniListId: 101922, slotType: "OP" as const, titles: ["Gurenge"] };
    expect(pickKaraoke(list, { ...target, clipDurationSec: 90 })?.kid).toBe("tv");
    expect(pickKaraoke(list, { ...target, clipDurationSec: 230 })?.kid).toBe("full");
    expect(pickKaraoke(list, target)?.kid).toBe("full");
  });
});

describe("rankKaraokeVersions", () => {
  const target = { aniListId: 101922, slotType: "OP" as const, titles: ["Gurenge"] };
  const kids = (list: ReturnType<typeof rankKaraokeVersions>) => list.map((entry) => entry.record.kid);

  it("lists only the song's anime and only records with a lyrics file", () => {
    const list = [record("other", { aniListIds: [1] }), record("nofile", { lyricsFile: null }), record("ok")];
    expect(kids(rankKaraokeVersions(list, target))).toEqual(["ok"]);
  });

  it("keeps a type or title mismatch, flagged and last", () => {
    const list = [record("ed", { songTypes: ["ED"] }), record("homura", { titles: ["Homura"] }), record("ok")];
    const ranked = rankKaraokeVersions(list, target);
    expect(kids(ranked)).toEqual(["ok", "ed", "homura"]);
    expect(ranked.map((entry) => entry.titleMatch)).toEqual([true, false, false]);
  });

  it("puts the closest length first and an unknown length after known ones", () => {
    const list = [record("none", { durationSec: null }), record("full", { durationSec: 240 }), record("tv", { durationSec: 89 })];
    expect(kids(rankKaraokeVersions(list, { ...target, clipDurationSec: 90 }))).toEqual(["tv", "full", "none"]);
  });

  it("keeps kara.moe's order without a clip length", () => {
    const list = [record("none", { durationSec: null }), record("full", { durationSec: 240 }), record("tv", { durationSec: 89 })];
    expect(kids(rankKaraokeVersions(list, target))).toEqual(["none", "full", "tv"]);
  });

  it("flags nothing as a title match without a slot type or titles", () => {
    expect(rankKaraokeVersions([record("a")], { ...target, slotType: null }).map((entry) => entry.titleMatch)).toEqual([false]);
    expect(rankKaraokeVersions([record("a")], { ...target, titles: [""] }).map((entry) => entry.titleMatch)).toEqual([false]);
  });

  it("ranks the saved search reply with 紅蓮華 first", () => {
    expect(rankKaraokeVersions(records, target)[0]).toMatchObject({ record: { kid: "bd6c9fed-ae4a-4eef-8e7b-47e4097f45ef" }, titleMatch: true });
  });
});
