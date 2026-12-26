import { describe, expect, it } from "vitest";
import { buildThemeHistory, otherUses, type SeriesShow } from "./partyThemeHistory.ts";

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
