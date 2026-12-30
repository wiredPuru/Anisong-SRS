import { describe, expect, it } from "vitest";
import { dismissedSongs, ownedSongs, parseDiscoverRequest, parseDiscoverSong } from "./discoverRules.ts";

const song = {
  annSongId: 5, animeAniListId: 10, themeSlot: "OP1", animeTitleRomaji: "Show", songTitle: "Song", artistName: "Singer",
  videoUrl: "https://naedist.animemusicquiz.com/a.webm", audioUrl: null, tier: "easy",
};

describe("parseDiscoverSong", () => {
  it("fills in what an online song never has", () => {
    expect(parseDiscoverSong(song)).toMatchObject({ resultKey: "adb:5", animethemesThemeId: null, songTitleNative: null, clipBlocked: false, tier: "easy" });
    expect(parseDiscoverSong({ ...song, tier: "impossible" })?.tier).toBeNull();
  });

  it.each([null, "song", {}, { ...song, annSongId: 0 }, { ...song, annSongId: "5" }, { ...song, animeAniListId: null }, { ...song, themeSlot: " " }, { ...song, videoUrl: null }])(
    "refuses %j",
    (value) => expect(parseDiscoverSong(value)).toBeNull(),
  );
});

describe("parseDiscoverRequest", () => {
  it("reads a mix, Random, and the songs waiting", () => {
    expect(parseDiscoverRequest({ difficulties: { veryEasy: 50, hard: 0 } })).toEqual({ difficulties: { veryEasy: 50 }, upcoming: [] });
    expect(parseDiscoverRequest({ difficulties: null, upcoming: [song] })).toMatchObject({ difficulties: null, upcoming: [{ annSongId: 5 }] });
  });

  it.each([null, {}, { difficulties: {} }, { difficulties: { tricky: 1 } }, { difficulties: null, upcoming: "x" }, { difficulties: null, upcoming: [{}] }, { difficulties: null, upcoming: Array(21).fill(song) }])(
    "refuses %#",
    (body) => expect(parseDiscoverRequest(body)).toHaveProperty("error"),
  );
});

describe("ownedSongs", () => {
  const owned = ownedSongs([
    { aniListId: 10, title: "Kaze wo Atsumete!", titleNative: "風をあつめて", artistName: "Happy End", themeSlot: "OP1" },
    { aniListId: 11, title: "Insert", titleNative: null, artistName: "Unknown Artist", themeSlot: "IN-77" },
    { aniListId: 12, title: "???", titleNative: "", artistName: "Nobody", themeSlot: "ED1" },
  ]);

  it("matches on show and title, whatever the spacing, punctuation or slot", () => {
    expect(owned({ annSongId: 1, aniListId: 10, songTitle: "kaze o  atsumete", artistName: null })).toBe(true);
    expect(owned({ annSongId: 1, aniListId: 10, songTitle: "風をあつめて", artistName: null })).toBe(true);
    expect(owned({ annSongId: 77, aniListId: 11, songTitle: "Other name", artistName: null })).toBe(true);
  });

  it("knows the same recording in another show, but not a cover or an unknown artist", () => {
    expect(owned({ annSongId: 1, aniListId: 99, songTitle: "Kaze wo Atsumete", artistName: "HAPPY END" })).toBe(true);
    expect(owned({ annSongId: 1, aniListId: 99, songTitle: "Kaze wo Atsumete", artistName: "Cover Band" })).toBe(false);
    expect(owned({ annSongId: 1, aniListId: 99, songTitle: "Insert", artistName: "Unknown Artist" })).toBe(false);
  });

  it("allows another song of the same show, the same title elsewhere, and titles with nothing to compare", () => {
    expect(owned({ annSongId: 1, aniListId: 10, songTitle: "Another Song", artistName: null })).toBe(false);
    expect(owned({ annSongId: 1, aniListId: 99, songTitle: "Kaze wo Atsumete", artistName: null })).toBe(false);
    expect(owned({ annSongId: 1, aniListId: 12, songTitle: "!!!", artistName: null })).toBe(false);
    expect(owned({ annSongId: 1, aniListId: 10, songTitle: null, artistName: null })).toBe(false);
  });
});

describe("dismissedSongs", () => {
  it("knows a song with no title by its id alone", () => {
    const untitled = parseDiscoverSong({ annSongId: 5, animeAniListId: 7, themeSlot: "OP1", animeTitleRomaji: "Show", audioUrl: "https://a/x.mp3" })!;
    const isDismissed = dismissedSongs([untitled]);
    expect(isDismissed({ annSongId: 5, aniListId: 7, songTitle: null, artistName: null })).toBe(true);
    expect(isDismissed({ annSongId: 6, aniListId: 7, songTitle: null, artistName: null })).toBe(false);
  });
});
