import { describe, expect, it } from "vitest";
import {
  activeLyricIndex,
  canRetryLyrics,
  lyricWindow,
  lyricsBandMessage,
  lyricsFetchLength,
  parseLyricsLanguages,
  shouldKeepLyrics,
  toggleLyricsLanguage,
  type LyricsLine,
  type LyricsReply,
} from "./listenLyrics.ts";

function line(timeMs: number | null, text: string | null): LyricsLine {
  return { timeMs, japanese: text, romaji: text === null ? null : `r-${text}` };
}

const LINES = [line(1000, "a"), line(5000, null), line(6000, "b"), line(9000, "c")];

function reply(status: LyricsReply["status"], lines: LyricsLine[] = []): LyricsReply {
  return { songId: 1, status, lrclibId: null, durationSec: null, offsetMs: 0, lines };
}

describe("activeLyricIndex", () => {
  it("is -1 before the first line and for an empty list", () => {
    expect(activeLyricIndex(LINES, 999, 0)).toBe(-1);
    expect(activeLyricIndex([], 5000, 0)).toBe(-1);
  });

  it("is the line on an exact stamp, between stamps, and after the last", () => {
    expect(activeLyricIndex(LINES, 1000, 0)).toBe(0);
    expect(activeLyricIndex(LINES, 5500, 0)).toBe(1);
    expect(activeLyricIndex(LINES, 7000, 0)).toBe(2);
    expect(activeLyricIndex(LINES, 600_000, 0)).toBe(3);
  });

  it("shifts by the offset", () => {
    expect(activeLyricIndex(LINES, 1000, 500)).toBe(-1);
    expect(activeLyricIndex(LINES, 5500, -1000)).toBe(2);
  });

  it("never activates untimed lines", () => {
    expect(activeLyricIndex([line(null, "a"), line(null, "b")], 10_000, 0)).toBe(-1);
  });
});

describe("lyricWindow", () => {
  it("shows only the upcoming line before the first", () => {
    expect(lyricWindow(LINES, -1)).toEqual({ previous: null, current: null, upcoming: LINES[0] });
  });

  it("surrounds a sung line with its sung neighbours, skipping gaps", () => {
    expect(lyricWindow(LINES, 2)).toEqual({ previous: LINES[0], current: LINES[2], upcoming: LINES[3] });
    expect(lyricWindow(LINES, 3)).toEqual({ previous: LINES[2], current: LINES[3], upcoming: null });
  });

  it("has no current line on a gap", () => {
    expect(lyricWindow(LINES, 1)).toEqual({ previous: LINES[0], current: null, upcoming: LINES[2] });
  });

  it("is empty for no lines", () => {
    expect(lyricWindow([], -1)).toEqual({ previous: null, current: null, upcoming: null });
  });
});

describe("lyricsBandMessage", () => {
  it("names every non-lyric state", () => {
    expect(lyricsBandMessage({ kind: "loading" })).toBe("Finding lyrics...");
    expect(lyricsBandMessage({ kind: "catalog" })).toBe("Lyrics are for library songs");
    expect(lyricsBandMessage({ kind: "failed" })).toBe("Couldn't reach LRCLIB");
    expect(lyricsBandMessage({ kind: "reply", reply: reply("none") })).toBe("No lyrics found for this song");
    expect(lyricsBandMessage({ kind: "reply", reply: reply("offline") })).toBe(
      "Lyrics need online mode the first time a song plays",
    );
    expect(lyricsBandMessage({ kind: "reply", reply: reply("unavailable") })).toBe("Couldn't reach LRCLIB");
  });

  it("is null when there are lines to show", () => {
    expect(lyricsBandMessage({ kind: "reply", reply: reply("synced", LINES) })).toBeNull();
    expect(lyricsBandMessage({ kind: "reply", reply: reply("plain", [line(null, "a")]) })).toBeNull();
    expect(lyricsBandMessage({ kind: "reply", reply: reply("synced") })).toBe("No lyrics found for this song");
  });

  it("offers Retry only after a failure", () => {
    expect(canRetryLyrics({ kind: "failed" })).toBe(true);
    expect(canRetryLyrics({ kind: "reply", reply: reply("unavailable") })).toBe(true);
    expect(canRetryLyrics({ kind: "reply", reply: reply("offline") })).toBe(false);
    expect(canRetryLyrics({ kind: "loading" })).toBe(false);
  });
});

describe("lyric languages", () => {
  it("defaults both on for missing, malformed, or both-off values", () => {
    const both = { japanese: true, romaji: true };
    expect(parseLyricsLanguages(null)).toEqual(both);
    expect(parseLyricsLanguages("{")).toEqual(both);
    expect(parseLyricsLanguages("7")).toEqual(both);
    expect(parseLyricsLanguages('{"japanese":false,"romaji":false}')).toEqual(both);
  });

  it("keeps one language turned off", () => {
    expect(parseLyricsLanguages('{"japanese":false}')).toEqual({ japanese: false, romaji: true });
  });

  it("refuses to turn off the last language", () => {
    const romajiOnly = { japanese: false, romaji: true };
    expect(toggleLyricsLanguage({ japanese: true, romaji: true }, "japanese")).toEqual(romajiOnly);
    expect(toggleLyricsLanguage(romajiOnly, "romaji")).toBe(romajiOnly);
    expect(toggleLyricsLanguage(romajiOnly, "japanese")).toEqual({ japanese: true, romaji: true });
  });
});

describe("lyrics fetching rules", () => {
  it("keeps found and not-found replies, never offline or outage ones", () => {
    expect(shouldKeepLyrics(reply("synced", LINES))).toBe(true);
    expect(shouldKeepLyrics(reply("plain"))).toBe(true);
    expect(shouldKeepLyrics(reply("none"))).toBe(true);
    expect(shouldKeepLyrics(reply("offline"))).toBe(false);
    expect(shouldKeepLyrics(reply("unavailable"))).toBe(false);
  });

  it("waits for the clip length, then gives up after ten seconds", () => {
    expect(lyricsFetchLength(91.5, 0)).toBe(91.5);
    expect(lyricsFetchLength(null, 9_999)).toBe("wait");
    expect(lyricsFetchLength(0, 2_000)).toBe("wait");
    expect(lyricsFetchLength(null, 10_000)).toBeNull();
  });
});
