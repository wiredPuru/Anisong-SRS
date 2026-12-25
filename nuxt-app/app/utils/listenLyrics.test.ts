import { describe, expect, it } from "vitest";
import {
  activeLyricIndex,
  canFixLyrics,
  characterEdges,
  karaokeSweepFraction,
  canRetryLyrics,
  formatLyricsLength,
  formatLyricsOffset,
  isSlimLyricsState,
  stepLyricsOffset,
  lyricWindow,
  lyricsBandMessage,
  lyricsFetchLength,
  lyricSweepFraction,
  lyricsBandMode,
  parseLyricsPlacement,
  parseLyricsLanguages,
  shouldKeepLyrics,
  syllableSweepFraction,
  toggleLyricsLanguage,
  type LyricSyllable,
  type LyricsLine,
  type LyricsReply,
} from "./listenLyrics.ts";

function line(timeMs: number | null, text: string | null): LyricsLine {
  return { timeMs, japanese: text, romaji: text === null ? null : `r-${text}`, syllables: null };
}

const LINES = [line(1000, "a"), line(5000, null), line(6000, "b"), line(9000, "c")];

function reply(status: LyricsReply["status"], lines: LyricsLine[] = []): LyricsReply {
  return { songId: 1, status, source: "lrclib", lrclibId: null, karamoeKid: null, durationSec: null, offsetMs: 0, lines };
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

describe("fixing a match", () => {
  it("offers a fix only for a stored answer", () => {
    expect(canFixLyrics({ kind: "reply", reply: reply("synced") })).toBe(true);
    expect(canFixLyrics({ kind: "reply", reply: reply("plain") })).toBe(true);
    expect(canFixLyrics({ kind: "reply", reply: reply("none") })).toBe(true);
    expect(canFixLyrics({ kind: "reply", reply: reply("offline") })).toBe(false);
    expect(canFixLyrics({ kind: "reply", reply: reply("unavailable") })).toBe(false);
    expect(canFixLyrics({ kind: "loading" })).toBe(false);
    expect(canFixLyrics({ kind: "catalog" })).toBe(false);
    expect(canFixLyrics({ kind: "failed" })).toBe(false);
  });

  it("formats a version's length as m:ss", () => {
    expect(formatLyricsLength(90)).toBe("1:30");
    expect(formatLyricsLength(238.586667)).toBe("3:59");
    expect(formatLyricsLength(5)).toBe("0:05");
    expect(formatLyricsLength(-3)).toBe("0:00");
    expect(formatLyricsLength(null)).toBe("-:--");
  });
});

describe("lyrics timing shift", () => {
  it("steps half a second either way within 30 seconds", () => {
    expect(stepLyricsOffset(0, 1)).toBe(500);
    expect(stepLyricsOffset(500, -1)).toBe(0);
    expect(stepLyricsOffset(-29_500, -1)).toBe(-30_000);
    expect(stepLyricsOffset(-30_000, -1)).toBe(-30_000);
    expect(stepLyricsOffset(30_000, 1)).toBe(30_000);
  });

  it("labels the shift with a sign and one decimal", () => {
    expect(formatLyricsOffset(0)).toBe("0.0s");
    expect(formatLyricsOffset(1000)).toBe("+1.0s");
    expect(formatLyricsOffset(-500)).toBe("-0.5s");
    expect(formatLyricsOffset(12_500)).toBe("+12.5s");
  });
});

describe("isSlimLyricsState", () => {
  it("slims only the states that last the whole song", () => {
    expect(isSlimLyricsState({ kind: "reply", reply: reply("none") })).toBe(true);
    expect(isSlimLyricsState({ kind: "reply", reply: reply("synced") })).toBe(true);
    expect(isSlimLyricsState({ kind: "reply", reply: reply("synced", LINES) })).toBe(false);
    expect(isSlimLyricsState({ kind: "catalog" })).toBe(true);
    expect(isSlimLyricsState({ kind: "loading" })).toBe(false);
    expect(isSlimLyricsState({ kind: "failed" })).toBe(false);
    expect(isSlimLyricsState({ kind: "reply", reply: reply("offline") })).toBe(false);
    expect(isSlimLyricsState({ kind: "reply", reply: reply("unavailable") })).toBe(false);
  });
});

describe("lyricSweepFraction", () => {
  const timed = [line(1000, "a"), line(3000, "b"), line(4000, null), line(20_000, "c"), line(40_000, "d")];

  it("is 0 at the exact start and before it, and for index -1", () => {
    expect(lyricSweepFraction(timed, 0, 1000, 0)).toBe(0);
    expect(lyricSweepFraction(timed, 0, 500, 0)).toBe(0);
    expect(lyricSweepFraction(timed, -1, 5000, 0)).toBe(0);
  });

  it("runs to the next stamp mid-line and holds at 1 past the window", () => {
    expect(lyricSweepFraction(timed, 0, 2000, 0)).toBe(0.5);
    expect(lyricSweepFraction(timed, 0, 3000, 0)).toBe(1);
    expect(lyricSweepFraction(timed, 0, 9000, 0)).toBe(1);
  });

  it("ends the window at a following gap line", () => {
    expect(lyricSweepFraction(timed, 1, 3500, 0)).toBe(0.5);
  });

  it("caps a long window at 8 seconds", () => {
    expect(lyricSweepFraction(timed, 3, 24_000, 0)).toBe(0.5);
    expect(lyricSweepFraction(timed, 3, 28_000, 0)).toBe(1);
  });

  it("sweeps the last line over 5 seconds", () => {
    expect(lyricSweepFraction(timed, 4, 42_500, 0)).toBe(0.5);
    expect(lyricSweepFraction(timed, 4, 50_000, 0)).toBe(1);
  });

  it("shifts by a positive or negative offset", () => {
    expect(lyricSweepFraction(timed, 0, 2500, 500)).toBe(0.5);
    expect(lyricSweepFraction(timed, 0, 1000, 500)).toBe(0);
    expect(lyricSweepFraction(timed, 0, 1500, -500)).toBe(0.5);
  });

  it("is 0 for an untimed line and 1 once past a zero-length window", () => {
    expect(lyricSweepFraction([line(null, "a")], 0, 5000, 0)).toBe(0);
    expect(lyricSweepFraction([line(1000, "a"), line(1000, "b")], 0, 1000, 0)).toBe(1);
  });
});

describe("parseLyricsPlacement", () => {
  it("reads video and treats anything else as band", () => {
    expect(parseLyricsPlacement("video")).toBe("video");
    expect(parseLyricsPlacement("band")).toBe("band");
    expect(parseLyricsPlacement(null)).toBe("band");
    expect(parseLyricsPlacement("Video")).toBe("band");
    expect(parseLyricsPlacement("{}")).toBe("band");
  });
});

describe("lyricsBandMode", () => {
  const sung = [line(1000, "a")];
  const cases: [string, Parameters<typeof lyricsBandMode>[0], string, string][] = [
    ["synced", { kind: "reply", reply: reply("synced", sung) }, "full", "none"],
    ["plain", { kind: "reply", reply: reply("plain", [line(null, "a")]) }, "full", "full"],
    ["loading", { kind: "loading" }, "full", "none"],
    ["none", { kind: "reply", reply: reply("none") }, "slim", "slim"],
    ["synced with no lines", { kind: "reply", reply: reply("synced") }, "slim", "slim"],
    ["catalog", { kind: "catalog" }, "slim", "slim"],
    ["offline", { kind: "reply", reply: reply("offline") }, "full", "slim"],
    ["unavailable", { kind: "reply", reply: reply("unavailable") }, "full", "slim"],
    ["failed", { kind: "failed" }, "full", "slim"],
  ];

  it.each(cases)("%s", (_name, state, band, video) => {
    expect(lyricsBandMode(state, "band")).toBe(band);
    expect(lyricsBandMode(state, "video")).toBe(video);
  });
});

const SYL: LyricSyllable[] = [
  { text: "tsu", startMs: 1000, durationMs: 400 },
  { text: "yo", startMs: 1400, durationMs: 400 },
  { text: "ku", startMs: 2000, durationMs: 1000 },
];
const EDGES = [
  { start: 0, end: 0.4 },
  { start: 0.4, end: 0.6 },
  { start: 0.6, end: 1 },
];

describe("syllableSweepFraction", () => {
  it("is 0 before the first syllable and for no syllables", () => {
    expect(syllableSweepFraction(SYL, EDGES, 999, 0)).toBe(0);
    expect(syllableSweepFraction([], [], 5000, 0)).toBe(0);
  });

  it("moves across a syllable's own edges", () => {
    expect(syllableSweepFraction(SYL, EDGES, 1200, 0)).toBeCloseTo(0.2);
    expect(syllableSweepFraction(SYL, EDGES, 2400, 0)).toBeCloseTo(0.76);
  });

  it("starts a syllable at its start edge", () => {
    expect(syllableSweepFraction(SYL, EDGES, 1400, 0)).toBeCloseTo(0.4);
  });

  it("holds the end of the last syllable sung between syllables", () => {
    expect(syllableSweepFraction(SYL, EDGES, 1900, 0)).toBeCloseTo(0.6);
  });

  it("is 1 after the last syllable", () => {
    expect(syllableSweepFraction(SYL, [{ start: 0, end: 0.3 }, { start: 0.3, end: 0.5 }, { start: 0.5, end: 0.9 }], 3000, 0)).toBe(1);
  });

  it("shifts with the offset like the line stamps", () => {
    expect(syllableSweepFraction(SYL, EDGES, 1700, 500)).toBeCloseTo(0.2);
    expect(syllableSweepFraction(SYL, EDGES, 700, -500)).toBeCloseTo(0.2);
    expect(syllableSweepFraction(SYL, EDGES, 1200, 500)).toBe(0);
  });

  it("counts a zero-length syllable as sung once reached", () => {
    const syllables = [
      { text: "a", startMs: 0, durationMs: 0 },
      { text: "b", startMs: 500, durationMs: 500 },
    ];
    expect(syllableSweepFraction(syllables, [{ start: 0, end: 0.5 }, { start: 0.5, end: 1 }], 0, 0)).toBe(0.5);
  });

  it("falls back to character edges when edges are short", () => {
    expect(syllableSweepFraction(SYL, EDGES.slice(0, 1), 1800, 0)).toBeCloseTo(5 / 7);
  });
});

describe("characterEdges", () => {
  it("splits by character count", () => {
    const edges = characterEdges([
      { text: "tsu", startMs: 0, durationMs: 1 },
      { text: "yo", startMs: 1, durationMs: 1 },
      { text: "ku", startMs: 2, durationMs: 1 },
    ]);
    expect(edges.map((edge) => edge.end - edge.start)).toEqual([3 / 7, 2 / 7, 2 / 7].map((value) => expect.closeTo(value)));
    expect(edges[2]!.end).toBe(1);
  });

  it("counts the space between words", () => {
    const edges = characterEdges([
      { text: "ku ", startMs: 0, durationMs: 1 },
      { text: "na", startMs: 1, durationMs: 1 },
    ]);
    expect(edges[0]!.start).toBe(0);
    expect(edges[0]!.end).toBeCloseTo(2 / 5);
    expect(edges[1]!.start).toBeCloseTo(3 / 5);
    expect(edges[1]!.end).toBe(1);
  });
});

describe("karaokeSweepFraction", () => {
  it("uses syllables when the line has them", () => {
    const lines: LyricsLine[] = [{ timeMs: 1000, japanese: null, romaji: "tsuyoku", syllables: SYL }];
    expect(karaokeSweepFraction(lines, 0, 1200, 0, EDGES)).toBeCloseTo(0.2);
  });

  it("sweeps the whole line otherwise", () => {
    expect(karaokeSweepFraction(LINES, 0, 3000, 0, [])).toBe(lyricSweepFraction(LINES, 0, 3000, 0));
  });
});
