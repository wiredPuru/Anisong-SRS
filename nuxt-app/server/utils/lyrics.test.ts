import { describe, expect, it } from "vitest";
import {
  buildLyricsLines,
  hasJapanese,
  normalizeTitle,
  parseLrc,
  pickLyricsVersion,
  rankLyricsVersions,
  titleMatches,
  type LyricsCandidate,
} from "./lyrics.ts";

function candidate(overrides: Partial<LyricsCandidate>): LyricsCandidate {
  return {
    id: 1,
    trackName: "紅蓮華",
    duration: 238,
    instrumental: false,
    plainLyrics: "強くなれる理由を知った",
    syncedLyrics: "[00:01.06] 強くなれる理由を知った",
    ...overrides,
  };
}

describe("parseLrc", () => {
  it("reads 2- and 3-digit fractions and whole seconds", () => {
    expect(parseLrc("[00:01.06] a\n[01:02.345] b\n[02:03] c")).toEqual([
      { timeMs: 1060, text: "a" },
      { timeMs: 62345, text: "b" },
      { timeMs: 123000, text: "c" },
    ]);
  });

  it("expands multi-stamp lines and sorts by time", () => {
    expect(parseLrc("[00:20.00][00:05.00] chorus\n[00:10.00] verse")).toEqual([
      { timeMs: 5000, text: "chorus" },
      { timeMs: 10000, text: "verse" },
      { timeMs: 20000, text: "chorus" },
    ]);
  });

  it("keeps blank gap lines and drops metadata, malformed, and unstamped lines", () => {
    expect(parseLrc("[ar:LiSA]\n[offset:+100]\n[00:01.00] a\n[00:15.71]\n[00:99.00] bad\nloose text")).toEqual([
      { timeMs: 1000, text: "a" },
      { timeMs: 15710, text: "" },
    ]);
  });

  it("returns nothing for empty input", () => {
    expect(parseLrc("")).toEqual([]);
  });
});

describe("title helpers", () => {
  it("detects kana and kanji only", () => {
    expect(hasJapanese("紅蓮華")).toBe(true);
    expect(hasJapanese("ぐれんげ")).toBe(true);
    expect(hasJapanese("Gurenge")).toBe(false);
  });

  it("normalizes width, case, spaces, and punctuation", () => {
    expect(normalizeTitle("Ｋａｉｋａｉ  Kitan!")).toBe("kaikaikitan");
  });

  it("matches containment either way and rejects other songs", () => {
    expect(titleMatches("紅蓮華 (TV Size)", ["Gurenge", "紅蓮華"])).toBe(true);
    expect(titleMatches("gurenge", ["Gurenge (TV Size)"])).toBe(true);
    expect(titleMatches("Homura", ["Gurenge", "紅蓮華"])).toBe(false);
    expect(titleMatches("!!!", ["Gurenge"])).toBe(false);
  });
});

describe("pickLyricsVersion", () => {
  const titles = ["Gurenge", "紅蓮華"];

  it("returns null when nothing is usable", () => {
    expect(pickLyricsVersion([], titles)).toBeNull();
    expect(
      pickLyricsVersion(
        [
          candidate({ id: 1, instrumental: true }),
          candidate({ id: 2, trackName: "Homura" }),
          candidate({ id: 3, syncedLyrics: null, plainLyrics: "  " }),
        ],
        titles,
      ),
    ).toBeNull();
  });

  it("prefers synced over plain", () => {
    const plain = candidate({ id: 1, syncedLyrics: null });
    const synced = candidate({ id: 2 });
    expect(pickLyricsVersion([plain, synced], titles)?.id).toBe(2);
  });

  it("treats a synced text with only blank stamps as plain", () => {
    const empty = candidate({ id: 1, syncedLyrics: "[00:01.00]" });
    const plain = candidate({ id: 2, syncedLyrics: null });
    expect(pickLyricsVersion([plain, empty], titles)?.id).toBe(2);
  });

  it("prefers Japanese script over romaji only", () => {
    const romaji = candidate({ id: 1, trackName: "Gurenge", syncedLyrics: "[00:01.03] Tsuyoku nareru" });
    const japanese = candidate({ id: 2 });
    expect(pickLyricsVersion([romaji, japanese], titles)?.id).toBe(2);
  });

  it("prefers the length closest to the clip, else keeps LRCLIB order", () => {
    const full = candidate({ id: 1, duration: 238 });
    const tv = candidate({ id: 2, duration: 92 });
    expect(pickLyricsVersion([full, tv], titles, 90)?.id).toBe(2);
    expect(pickLyricsVersion([full, tv], titles)?.id).toBe(1);
    expect(pickLyricsVersion([full, tv], titles, 0)?.id).toBe(1);
  });
});

describe("rankLyricsVersions", () => {
  const titles = ["Gurenge", "紅蓮華"];

  it("ranks title mismatches last and flags them", () => {
    const ranked = rankLyricsVersions(
      [
        candidate({ id: 1, trackName: "Homura" }),
        candidate({ id: 2, syncedLyrics: null }),
        candidate({ id: 3 }),
      ],
      titles,
    );
    expect(ranked.map((entry) => [entry.candidate.id, entry.titleMatch, entry.synced])).toEqual([
      [3, true, true],
      [2, true, false],
      [1, false, true],
    ]);
    expect(ranked[0]?.japanese).toBe(true);
  });

  it("drops instrumental and empty versions", () => {
    const ranked = rankLyricsVersions(
      [
        candidate({ id: 1, instrumental: true }),
        candidate({ id: 2, syncedLyrics: null, plainLyrics: "  " }),
        candidate({ id: 3, trackName: "Other" }),
      ],
      titles,
    );
    expect(ranked.map((entry) => entry.candidate.id)).toEqual([3]);
  });

  it("leaves pickLyricsVersion empty when only mismatched titles remain", () => {
    expect(pickLyricsVersion([candidate({ trackName: "Other" })], titles)).toBeNull();
  });
});

describe("buildLyricsLines", () => {
  const romaji = async (text: string) => `r(${text})`;

  it("gives Japanese synced lines romaji and keeps gaps", async () => {
    const result = await buildLyricsLines(
      { syncedLyrics: "[00:01.00] 紅蓮\n[00:05.00]\n[00:06.00] Oh yeah", plainLyrics: null },
      romaji,
    );
    expect(result).toEqual({
      synced: true,
      lines: [
        { timeMs: 1000, japanese: "紅蓮", romaji: "r(紅蓮)", syllables: null },
        { timeMs: 5000, japanese: null, romaji: null, syllables: null },
        { timeMs: 6000, japanese: "Oh yeah", romaji: "r(Oh yeah)", syllables: null },
      ],
    });
  });

  it("shows a romaji-only version as sent", async () => {
    const result = await buildLyricsLines({ syncedLyrics: "[00:01.00] Tsuyoku", plainLyrics: null }, romaji);
    expect(result.lines).toEqual([{ timeMs: 1000, japanese: null, romaji: "Tsuyoku", syllables: null }]);
  });

  it("falls back to plain lines with no times and trims blank ends", async () => {
    const result = await buildLyricsLines({ syncedLyrics: null, plainLyrics: "\n紅蓮\n\nOh\n\n" }, romaji);
    expect(result).toEqual({
      synced: false,
      lines: [
        { timeMs: null, japanese: "紅蓮", romaji: "r(紅蓮)", syllables: null },
        { timeMs: null, japanese: null, romaji: null, syllables: null },
        { timeMs: null, japanese: "Oh", romaji: "r(Oh)", syllables: null },
      ],
    });
  });
});
