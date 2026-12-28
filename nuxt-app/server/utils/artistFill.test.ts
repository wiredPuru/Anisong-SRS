import { describe, expect, it } from "vitest";
import { artistFromThemes, artistPrompt, matchArtists, parseArtistReply } from "./artistFill.ts";

const song = { animeTitle: "Soul Eater NOT!", songTitle: "monochrome", themeSlot: "OP1" };
const theme = (themeSlot: string, songTitle: string | null, artistName: string | null) => ({ themeSlot, songTitle, artistName });

describe("artistFromThemes", () => {
  it("takes the artist of the same title, whatever its slot, case or punctuation", () => {
    expect(artistFromThemes(song, [theme("OP2", "Mono-chrome", "Dancing Dolls"), theme("ED1", "Other", "Someone")])).toBe("Dancing Dolls");
  });
  it("needs a match that names an artist", () => {
    expect(artistFromThemes(song, [])).toBeNull();
    expect(artistFromThemes(song, [theme("OP1", "Another song", "Someone"), theme("OP1", "monochrome", null)])).toBeNull();
    expect(artistFromThemes({ ...song, songTitle: "!!!" }, [theme("OP1", "???", "Someone")])).toBeNull();
  });
  it("tells two artists of one title apart by slot, or not at all", () => {
    const covers = [theme("OP1", "monochrome", "A"), theme("ED3", "monochrome", "B")];
    expect(artistFromThemes(song, covers)).toBe("A");
    expect(artistFromThemes({ ...song, themeSlot: "ED9" }, covers)).toBeNull();
    expect(artistFromThemes({ ...song, themeSlot: "ED9" }, [theme("OP1", "monochrome", "A"), theme("ED3", "monochrome", "A")])).toBe("A");
  });
  it("never pairs an insert with an opening or ending", () => {
    expect(artistFromThemes(song, [theme("IN-12", "monochrome", "A")])).toBeNull();
    expect(artistFromThemes({ ...song, themeSlot: "IN-12" }, [theme("IN-12", "monochrome", "A")])).toBe("A");
  });
});

describe("matchArtists", () => {
  it("fills only songs matched in their own show, and never with a placeholder", () => {
    const at = (id: number, songTitle: string, aniListId: number) => ({ id, songTitle, themeSlot: "OP1", aniListId });
    const shows = new Map([[1, [theme("OP1", "Tank!", "Seatbelts"), theme("ED1", "Blue", "Unknown artist")]], [2, [theme("OP1", "H.T.", "Tsuneo Imahori")]]]);
    const matched = matchArtists([at(1, "Tank!", 1), at(2, "Tank!", 2), at(3, "Blue", 1), at(4, "Tank!", 9)], shows);
    expect(matched.map(({ song, artist }) => [song.id, artist])).toEqual([[1, "Seatbelts"]]);
  });
});

describe("artistPrompt", () => {
  it("lists the named songs and never the internal insert number", () => {
    const prompt = artistPrompt({ ...song, themeSlot: "IN-12" }, [theme("IN-12", "x", "A"), theme("ED1", "y", null)]);
    expect(prompt).toContain("- Insert song | x | A");
    expect(prompt).not.toContain("IN-12");
    expect(prompt).not.toContain("| y |");
    expect(artistPrompt(song, [])).toContain("- none");
  });
});

describe("parseArtistReply", () => {
  const themes = [theme("OP1", "x", "ANZA")];
  it("says where the name came from by checking the list, not by trusting the reply", () => {
    expect(parseArtistReply('{"artist":"ANZA","from":"memory"}', themes)).toEqual({ artist: "ANZA", from: "list" });
    expect(parseArtistReply('```json\n{"artist":" ChouCho ","from":"list"}\n```', themes)).toEqual({ artist: "ChouCho", from: "memory" });
  });
  it("uses the last answer when it corrects itself", () => {
    expect(parseArtistReply('{"artist":"A"} Actually: {"artist":"ANZA"}', themes)).toEqual({ artist: "ANZA", from: "list" });
  });
  it("reads not knowing as no artist", () => {
    for (const reply of ['{"artist":null}', '{"artist":" "}', '{"artist":"Unknown Artist"}', JSON.stringify({ artist: "a".repeat(201) })]) expect(parseArtistReply(reply, themes)).toBeNull();
  });
  it("reports a reply with no answer in it", () => {
    for (const reply of ["", "I am not sure", "{broken}", '{"artist":3}']) expect(parseArtistReply(reply, themes)).toBe("unreadable");
  });
});
