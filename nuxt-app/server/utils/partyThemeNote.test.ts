import { describe, expect, it } from "vitest";
import type { PartyHistoryShow } from "./partyThemeHistory.ts";
import { themeNote } from "./partyThemeNote.ts";

const theme = (slot: string, song: string, match: "playing" | null = null, versions = 1) => ({
  slot, song, artist: "", match, slotMatters: false,
  versions: Array.from({ length: versions }, (_, i) => ({ version: i + 1, episodes: null })),
});
const show = (aniListId: number, title: string, year: number | null, themes: PartyHistoryShow["themes"], current = false): PartyHistoryShow => ({ aniListId, title, year, current, themes });
const openings = (count: number, prefix = "Song") => Array.from({ length: count }, (_, i) => theme(`OP${i + 1}`, `${prefix} ${i + 1}`));

const first = show(1, "Black Clover", 2017, [...openings(13), theme("ED1", "End")]);

describe("themeNote", () => {
  it("counts a later season's opening on from the seasons before it", () => {
    const second = show(9, "Black Clover Season 2", 2026, [theme("OP1", "A"), theme("OP2", "B", "playing")], true);
    expect(themeNote([second, first])).toEqual({ overall: 15, versions: 1 });
    const ending = show(9, "Black Clover Season 2", 2026, [theme("ED1", "C", "playing")], true);
    expect(themeNote([ending, first])?.overall).toBe(2);
  });

  it("says nothing for a first season, or a show already numbered on", () => {
    const own = show(1, "Black Clover", 2017, [theme("OP3", "Song 3", "playing"), theme("OP1", "Song 1")], true);
    expect(themeNote([own, show(9, "Black Clover Season 2", 2026, openings(2, "New"))])).toBeNull();
    expect(themeNote([show(9, "Black Clover Season 2", 2026, [theme("OP14", "A", "playing")], true), first])).toBeNull();
  });

  it("leaves out films, other series, reused songs and shows with no year", () => {
    const second = show(9, "Black Clover Season 2", 2026, [theme("OP1", "A", "playing")], true);
    const others = [
      show(2, "Black Clover Movie", 2020, openings(1, "Film")),
      show(3, "Clover", 2010, openings(4, "Other")),
      show(4, "Black Clover (Special)", 2018, [theme("OP1", "Song 1")]),
      show(5, "Black Clover", null, openings(5, "Undated")),
    ];
    expect(themeNote([second, first, ...others])?.overall).toBe(14);
  });

  it("marks a theme that aired in several versions", () => {
    expect(themeNote([show(1, "Show", 2020, [theme("OP1", "A", "playing", 3)], true)])).toEqual({ overall: null, versions: 3 });
    expect(themeNote(null)).toBeNull();
    expect(themeNote([show(1, "Show", 2020, [theme("IN", "A", "playing")], true)])).toBeNull();
  });
});
