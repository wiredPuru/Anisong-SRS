import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { karaokeLyricsLines, parseKaraokeAss, type KaraokeLine } from "./karaokeAss.ts";

const gurenge = readFileSync(fileURLToPath(new URL("./fixtures/gurenge.ass", import.meta.url)), "utf8");

const HEADER = "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";

function events(...lines: string[]): string {
  return HEADER + lines.join("\n");
}

describe("parseKaraokeAss", () => {
  it("reads the karaoke comments of a real file, BOM and all", () => {
    expect(gurenge.charCodeAt(0)).toBe(0xfeff);
    const lines = parseKaraokeAss(gurenge);
    expect(lines.length).toBe(24);
    const first = lines[0]!;
    expect(first.startMs).toBe(1160);
    expect(first.endMs).toBe(7540);
    expect(first.syllables[0]).toEqual({ text: "tsu", startMs: 1160, durationMs: 360 });
    expect(first.syllables[1]).toEqual({ text: "yo", startMs: 1520, durationMs: 340 });
    expect(first.syllables[2]).toEqual({ text: "ku ", startMs: 1860, durationMs: 1080 });
  });

  it("ignores template comments and generated fx dialogue when karaoke comments exist", () => {
    const lines = parseKaraokeAss(
      events(
        "Comment: 0,0:00:00.42,0:00:01.07,Default,,0,0,0,template pre-line all keeptags,{\\k90}",
        "Comment: 0,0:00:02.00,0:00:03.00,Default,,0,0,0,karaoke,{\\k50}a{\\k50}b",
        "Dialogue: 0,0:00:01.00,0:00:03.20,Default,,0,0,0,fx,{\\k90\\fad(300,200)}{\\k50}a{\\k50}b",
      ),
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]!.startMs).toBe(2000);
  });

  it("falls back to dialogue with an empty effect and \\k tags", () => {
    const lines = parseKaraokeAss(
      events(
        "Dialogue: 0,0:00:02.00,0:00:03.00,Default,,0,0,0,,{\\k50}la{\\k50}la",
        "Dialogue: 0,0:00:04.00,0:00:05.00,Default,,0,0,0,,No timing here",
        "Dialogue: 0,0:00:06.00,0:00:07.00,Default,,0,0,0,fx,{\\k50}fx",
      ),
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]!.syllables.map((s) => s.text)).toEqual(["la", "la"]);
  });

  it("reads \\k, \\kf, \\K and \\ko, with a space before the number", () => {
    const [line] = parseKaraokeAss(
      events("Comment: 0,0:00:01.00,0:00:05.00,Default,,0,0,0,karaoke,{\\k10}a{\\kf20}b{\\K30}c{\\ko40}d{\\kf 50}e"),
    );
    expect(line!.syllables).toEqual([
      { text: "a", startMs: 1000, durationMs: 100 },
      { text: "b", startMs: 1100, durationMs: 200 },
      { text: "c", startMs: 1300, durationMs: 300 },
      { text: "d", startMs: 1600, durationMs: 400 },
      { text: "e", startMs: 2000, durationMs: 500 },
    ]);
  });

  it("drops empty tail syllables and strips other override tags", () => {
    const [line] = parseKaraokeAss(
      events("Comment: 0,0:00:01.00,0:00:05.00,Default,,0,0,0,karaoke,{\\k10\\c&HFFFFFF&}no{\\i1}{\\k20}ko\\Nri{\\k0}{\\k68}"),
    );
    expect(line!.syllables).toEqual([
      { text: "no", startMs: 1000, durationMs: 100 },
      { text: "ko ri", startMs: 1100, durationMs: 200 },
    ]);
  });

  it("reads hour-long timestamps and commas in the text, and sorts lines", () => {
    const lines = parseKaraokeAss(
      events(
        "Comment: 0,1:02:03.45,1:02:05.00,Default,,0,0,0,karaoke,{\\k10}late, yes",
        "Comment: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,karaoke,{\\k10}early",
      ),
    );
    expect(lines.map((line) => line.startMs)).toEqual([1000, 3_723_450]);
    expect(lines[1]!.syllables[0]!.text).toBe("late, yes");
  });

  it("gives [] for an empty or malformed file", () => {
    expect(parseKaraokeAss("")).toEqual([]);
    expect(parseKaraokeAss("not an ass file\n{\\k10}a")).toEqual([]);
    expect(parseKaraokeAss(events("Comment: 0,bad,0:00:02.00,Default,,0,0,0,karaoke,{\\k10}a"))).toEqual([]);
  });
});

function line(startMs: number, endMs: number, text: string): KaraokeLine {
  return { startMs, endMs, syllables: [{ text, startMs, durationMs: endMs - startMs }] };
}

describe("karaokeLyricsLines", () => {
  it("joins syllables into romaji and keeps them", () => {
    const [first] = karaokeLyricsLines(parseKaraokeAss(gurenge));
    expect(first!.timeMs).toBe(1160);
    expect(first!.japanese).toBeNull();
    expect(first!.romaji).toBe("tsuyoku nareru riyuu wo shitta");
    expect(first!.syllables).toHaveLength(12);
  });

  it("adds a gap line after a long break and after the last line only", () => {
    const result = karaokeLyricsLines([line(1000, 3000, "a"), line(4000, 6000, "b"), line(5500, 7000, "c"), line(9500, 10000, "d")]);
    expect(result.map((entry) => [entry.timeMs, entry.romaji])).toEqual([
      [1000, "a"],
      [4000, "b"],
      [5500, "c"],
      [7000, null],
      [9500, "d"],
      [10000, null],
    ]);
    expect(result[3]!.syllables).toBeNull();
  });
});
