import { describe, expect, it } from "vitest";
import { retypeMatches, retypeParts, type RetypeCard } from "./retypeAnswer";

const card: RetypeCard = {
  animeTitleEnglish: "Lucky☆Star",
  animeTitleRomaji: "Raki☆Suta",
  animeTitleNative: "らき☆すた",
  songTitle: "Motteke! Sailor Fuku",
  songTitleNative: "もってけ!セーラーふく",
  artistName: "Aya Hirano",
  themeSlot: "OP1",
};
const only = (category: "title" | "song" | "slot" | "artist", change: Partial<RetypeCard> = {}) => retypeParts({ ...card, ...change }, [category])[0]!;

describe("retypeParts", () => {
  it("asks for nothing when nothing was missed", () => {
    expect(retypeParts(card, [])).toEqual([]);
  });

  it("asks only for the missed parts, in the usual order", () => {
    expect(retypeParts(card, ["artist", "title"]).map((part) => [part.label, part.target])).toEqual([
      ["Anime", "Lucky☆Star"],
      ["Artist", "Aya Hirano"],
    ]);
  });

  it("falls back to the next title, and skips a part with nothing to type", () => {
    expect(only("title", { animeTitleEnglish: "" }).target).toBe("Raki☆Suta");
    expect(retypeParts({ ...card, artistName: " " }, ["artist"])).toEqual([]);
  });

  it("shows a slot without its suffix or an insert's internal id", () => {
    expect(only("slot", { themeSlot: "ED1-EN" }).target).toBe("ED1");
    expect(only("slot", { themeSlot: "IN-21049" }).target).toBe("Insert");
  });
});

describe("retypeMatches", () => {
  it("accepts any of the titles, ignoring case, spacing and punctuation", () => {
    for (const typed of ["lucky star", "LUCKYSTAR", "raki suta", "らきすた"]) expect(retypeMatches(only("title"), typed)).toBe(true);
    expect(retypeMatches(only("song"), "motteke sailor fuku")).toBe(true);
  });

  it("needs the whole answer", () => {
    for (const typed of ["", "  ", "lucky", "lucky star 2", "!"]) expect(retypeMatches(only("title"), typed)).toBe(false);
  });

  it("accepts a multiplication sign as an x or left out", () => {
    const part = only("title", { animeTitleEnglish: "SPY×FAMILY" });
    for (const typed of ["spy x family", "spy family", "SPY×FAMILY"]) expect(retypeMatches(part, typed)).toBe(true);
  });

  it("ignores accents, and still matches a title made only of symbols", () => {
    expect(retypeMatches(only("artist", { artistName: "Café" }), "cafe")).toBe(true);
    expect(retypeMatches(only("song", { songTitle: "!!!" }), "!!!")).toBe(true);
    expect(retypeMatches(only("song", { songTitle: "!!!" }), "???")).toBe(false);
  });

  it("accepts a slot written out", () => {
    for (const typed of ["op1", "OP 1", "opening 1"]) expect(retypeMatches(only("slot"), typed)).toBe(true);
    for (const typed of ["ed1", "op", "op10"]) expect(retypeMatches(only("slot"), typed)).toBe(false);
    expect(retypeMatches(only("slot", { themeSlot: "IN-21049" }), "insert song")).toBe(true);
  });
});
