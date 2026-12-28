import { describe, expect, it } from "vitest";
import { addMissingShows, buildThemeHistory, matchHistoryPick, missingFamily, otherUses, type SeriesShow } from "./partyThemeHistory.ts";

const theme = (slot: string, title: string) => ({ slot, titles: [title], artist: "A", versions: [] });
const onePiece: SeriesShow = { aniListIds: [21], title: "One Piece", year: 1999, themes: [theme("OP10", "We Are! 10th"), theme("ED1", "Memories"), theme("OP7", "We Are!"), theme("OP1", "We Are!")] };
const film: SeriesShow = { aniListIds: [459], title: "One Piece Movie", year: 1998, themes: [theme("OP1", "We are!")] };
const song = { aniListId: 21, animeTitle: "One Piece", songTitle: "We Are!", artistName: "A", themeSlot: "OP1" };

describe("buildThemeHistory", () => {
  it("puts the song's own show first, in slot order, and marks every use of the song", () => {
    const history = buildThemeHistory([film, onePiece], song);
    expect(history.map((show) => [show.title, show.current])).toEqual([["One Piece", true], ["One Piece Movie", false]]);
    expect(history[0]!.themes.map((entry) => [entry.slot, entry.match])).toEqual([["OP1", "playing"], ["OP7", "same"], ["OP10", null], ["ED1", null]]);
    expect(otherUses(history).map((show) => show.themes.map((entry) => entry.slot))).toEqual([["OP7"], ["OP1"]]);
  });

  it("goes by title when the providers number the slot differently", () => {
    const show = { ...onePiece, themes: [theme("ED1", "First"), theme("ED2", "Second")] };
    const [current] = buildThemeHistory([show], { ...song, songTitle: "Second", themeSlot: "ED1" });
    expect(current!.themes.map((entry) => entry.match)).toEqual([null, "playing"]);
  });

  it("still lists the playing song when the show or its title is not found", () => {
    expect(buildThemeHistory([], song)).toMatchObject([{ title: "One Piece", current: true, themes: [{ slot: "OP1", match: "playing" }] }]);
    expect(buildThemeHistory([onePiece], { ...song, songTitle: "Unknown" })[0]!.themes[0]).toMatchObject({ song: "Unknown", match: "playing" });
    expect(otherUses(null)).toEqual([]);
  });
});

describe("filling in shows a provider lacks", () => {
  const family = [
    { aniListId: 1, malId: 11, title: "Show OVA", year: 2014 },
    { aniListId: 2, malId: 12, title: "Show", year: 2014 },
    { aniListId: 3, malId: null, title: "Show Recap", year: 2015 },
  ];
  const tv: SeriesShow = { aniListIds: [2], title: "Show", year: 2014, themes: [theme("OP1", "CLICK"), theme("ED1", "Heart")] };

  it("lists an OVA beside its TV season, so a shared opening is recognised", () => {
    const missing = missingFamily([tv], family);
    expect(missing.map((member) => member.aniListId)).toEqual([1, 3]);
    const row = { aniListId: 1, slot: "OP1", title: "CLICK", artist: "ClariS" };
    const shows = addMissingShows([tv], missing, [row, row, { ...row, slot: null }, { ...row, aniListId: 9 }]);
    expect(shows.map((show) => [show.title, show.themes.length])).toEqual([["Show", 2], ["Show OVA", 1]]);
    const history = buildThemeHistory(shows, { aniListId: 1, animeTitle: "Show OVA", songTitle: "CLICK", artistName: "ClariS", themeSlot: "OP1" });
    expect(history.map((show) => [show.title, show.themes[0]!.match])).toEqual([["Show OVA", "playing"], ["Show", "same"]]);
  });

  it("replaces a show listed without themes instead of repeating it", () => {
    const empty = { ...tv, themes: [] };
    const shows = addMissingShows([empty], missingFamily([empty], family), [{ aniListId: 2, slot: "OP1", title: "CLICK", artist: "ClariS" }]);
    expect(shows).toHaveLength(1);
    expect(shows[0]!.themes).toHaveLength(1);
  });
});

describe("matchHistoryPick", () => {
  const entries = [
    { slot: "ED2", titles: ["Song"] },
    { slot: "OP2", titles: ["Song", "ソング"] },
    { slot: "OP1", titles: ["Other"] },
  ];
  const read = (entry: (typeof entries)[number]) => entry;

  it("goes by title, using the slot to choose between uses of one song", () => {
    expect(matchHistoryPick(entries, { slot: "OP2", song: "Song", exactSlot: false }, read)).toBe(entries[1]);
    expect(matchHistoryPick(entries, { slot: "OP2", song: "Other", exactSlot: false }, read)).toBe(entries[2]);
  });

  it("never settles for the slot alone", () => {
    expect(matchHistoryPick(entries, { slot: "OP1", song: "Missing", exactSlot: false }, read)).toBeUndefined();
  });

  it("takes no other slot when the show reuses the title", () => {
    expect(matchHistoryPick(entries, { slot: "OP7", song: "Song", exactSlot: true }, read)).toBeUndefined();
    expect(matchHistoryPick(entries, { slot: "ED2", song: "Song", exactSlot: true }, read)).toBe(entries[0]);
  });
});

describe("slotMatters", () => {
  it("marks repeated titles and special cuts", () => {
    const theme = (slot: string, title: string) => ({ slot, titles: [title], artist: "", versions: [] });
    const shows = [{ aniListIds: [1], title: "Show", year: null, themes: [theme("OP1", "We Are!"), theme("OP2", "Believe"), theme("OP3-EN", "Hope"), theme("OP7", "We Are")] }];
    const [show] = buildThemeHistory(shows, { aniListId: 1, animeTitle: "Show", songTitle: "Believe", artistName: "", themeSlot: "OP2" });
    expect(show!.themes.filter((row) => row.slotMatters).map((row) => row.slot)).toEqual(["OP1", "OP3-EN", "OP7"]);
  });
});

describe("the playing row's artist", () => {
  const shows = [{ aniListIds: [7593], title: "Kiss x Sis (TV)", year: 2010, themes: [
    { slot: "OP1", titles: ["Balance KISS"], artist: "Ayana Taketatsu", versions: [] },
    { slot: "ED1", titles: ["Our Steady Boy"], artist: "YuiKaori", versions: [] },
  ] }];
  const artists = (artistName: string) =>
    buildThemeHistory(shows, { aniListId: 7593, animeTitle: "Kiss x Sis", songTitle: "Balance KISS", artistName, themeSlot: "OP1" })[0]!.themes.map((row) => row.artist);

  it("is the one on the reveal card, and the other rows keep theirs", () => {
    expect(artists("AkoRiko")).toEqual(["AkoRiko", "YuiKaori"]);
  });

  it("stays the provider's when the song has no known artist", () => {
    expect(artists("Unknown Artist")[0]).toBe("Ayana Taketatsu");
    expect(artists("")[0]).toBe("Ayana Taketatsu");
  });
});
