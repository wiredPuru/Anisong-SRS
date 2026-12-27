import { describe, expect, it } from "vitest";
import type { PartyAnswer } from "./partyGame.ts";
import { answerKey, parseTypedAnswer, suggestNames, typedIsRight } from "./partyTyping.ts";

const answer = {
  animeTitleEnglish: "Oreimo",
  animeTitleRomaji: "Ore no Imouto ga Konna ni Kawaii Wake ga Nai",
  animeTitleNative: "俺の妹がこんなに可愛いわけがない",
  songTitle: "Signalize!",
  artistName: "Hisako Kanemoto & Sumire Uesaka",
} as PartyAnswer;

describe("typedIsRight", () => {
  it("takes any of the show's titles, whatever the case, spacing and punctuation", () => {
    for (const typed of ["oreimo", "ORE NO IMOUTO ga konnani kawaii wakeganai", "俺の妹がこんなに可愛いわけがない"]) expect(typedIsRight("anime", answer, typed)).toBe(true);
    expect(typedIsRight("anime", answer, "Ore no Imouto")).toBe(false);
    expect(typedIsRight("song", answer, " signalize ")).toBe(true);
  });

  it("never takes a blank answer, even when the answer itself is missing", () => {
    expect(typedIsRight("song", answer, "  ")).toBe(false);
    expect(typedIsRight("song", { ...answer, songTitle: "" }, "")).toBe(false);
  });

  it("takes one of several credited artists, in any order, but nobody who is not credited", () => {
    expect(typedIsRight("artist", answer, "Sumire Uesaka")).toBe(true);
    expect(typedIsRight("artist", answer, "sumire uesaka, hisako kanemoto")).toBe(true);
    expect(typedIsRight("artist", answer, "Sumire Uesaka, Yui Hori")).toBe(false);
    expect(typedIsRight("artist", { ...answer, artistName: "ROUND TABLE feat. Nino" }, "Round Table")).toBe(true);
    expect(typedIsRight("artist", { ...answer, artistName: "Unknown Artist" }, "unknown artist")).toBe(false);
  });

  it("keeps seasons and names made of symbols apart", () => {
    expect(answerKey("K-ON!!")).toBe(answerKey("k-on"));
    expect(answerKey("Show 2")).not.toBe(answerKey("Show 3"));
    expect(answerKey("!!")).not.toBe(answerKey("??"));
    expect(answerKey("HUNTER×HUNTER")).toBe("hunterxhunter");
    expect(answerKey("が")).not.toBe(answerKey("か"));
  });
});

describe("suggestNames", () => {
  const sources = [{ names: ["Spice and Wolf", "Ookami to Koushinryou"] }, { names: ["Wolf's Rain"] }, { names: ["Wolf Children"] }, { names: ["Wolf's Rain"] }];

  it("puts names starting with the text first and lists each once", () => {
    expect(suggestNames(sources, "wolf")).toEqual(["Wolf's Rain", "Wolf Children", "Spice and Wolf"]);
  });

  it("shows the title that matched", () => {
    expect(suggestNames(sources, "ookami")).toEqual(["Ookami to Koushinryou"]);
  });

  it("waits for two characters and respects the limit", () => {
    expect(suggestNames(sources, "w")).toEqual([]);
    expect(suggestNames(sources, "wolf", 1)).toHaveLength(1);
  });
});

describe("parseTypedAnswer", () => {
  it("trims the three boxes and refuses anything else", () => {
    expect(parseTypedAnswer({ anime: " A ", song: "", artist: "B" })).toEqual({ anime: "A", song: "", artist: "B" });
    for (const bad of [null, {}, { anime: "A", song: 1, artist: "" }, { anime: "x".repeat(201), song: "", artist: "" }]) expect(parseTypedAnswer(bad)).toBeNull();
  });
});
