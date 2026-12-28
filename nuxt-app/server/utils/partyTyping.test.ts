import { describe, expect, it } from "vitest";
import type { PartyAnswer } from "./partyGame.ts";
import { answerKey, parentShowNames, parseTypedAnswer, suggestNames, typedIsRight } from "./partyTyping.ts";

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

  it("takes the series for any of its seasons, but not another season", () => {
    const third = { ...answer, animeTitleEnglish: "Mob Psycho 100 III", animeTitleRomaji: "Mob Psycho 100 III", animeTitleNative: "モブサイコ100 III" };
    for (const typed of ["mob psycho", "Mob Psycho 100", "mob psycho 100 iii"]) expect(typedIsRight("anime", third, typed)).toBe(true);
    for (const typed of ["Mob Psycho 100 II", "Mob", "Psycho"]) expect(typedIsRight("anime", third, typed)).toBe(false);
  });

  it("takes any title of a related show this one is named after", () => {
    const fourth = { ...answer, animeTitleEnglish: "HAIKYU!! TO THE TOP", animeTitleRomaji: "Haikyuu!! TO THE TOP", animeTitleNative: "" };
    const parents = parentShowNames(fourth, [["Haikyuu!!", "HAIKYU!!"], ["Haikyuu!! Second Season", "HAIKYU!! 2nd Season"]]);
    expect(parents).toEqual(["Haikyuu!!", "HAIKYU!!"]);
    expect(typedIsRight("anime", fourth, "haikyu", { parents })).toBe(true);
    expect(typedIsRight("anime", fourth, "haikyu second season", { parents })).toBe(false);
  });

  it("takes an opening's number counted over the whole series too", () => {
    for (const typed of ["OP1", "OP15"]) expect(typedIsRight("slot", { ...answer, themeSlot: "OP1" }, typed, { overall: 15 })).toBe(true);
    for (const typed of ["OP5", "ED15", ""]) expect(typedIsRight("slot", { ...answer, themeSlot: "OP1" }, typed, { overall: 15 })).toBe(false);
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

  it("needs the kind and its number, except for an insert", () => {
    const right = (themeSlot: string, picked: string) => typedIsRight("slot", { ...answer, themeSlot }, picked);
    for (const [stored, picked] of [["OP1", "OP1"], ["ED1-EN", "ED1"], ["OP12", "OP12"], ["IN-21049", "IN"], ["IN", "IN"]] as const) expect(right(stored, picked)).toBe(true);
    for (const [stored, picked] of [["OP1", "ED1"], ["OP1", "OP2"], ["OP12", "OP1"], ["OP1", "IN"], ["IN-1", "OP1"], ["OP1", ""]] as const) expect(right(stored, picked)).toBe(false);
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
    expect(parseTypedAnswer({ anime: " A ", song: "", artist: "B" })).toEqual({ anime: "A", slot: "", song: "", artist: "B" });
    for (const slot of ["OP1", "ED12", "IN", ""]) expect(parseTypedAnswer({ anime: "", slot, song: "", artist: "" })?.slot).toBe(slot);
    for (const slot of ["OP", "OP0", "op1", "IN-5", "XX1", 1]) expect(parseTypedAnswer({ anime: "", slot, song: "", artist: "" })).toBeNull();
    for (const bad of [null, {}, { anime: "A", song: 1, artist: "" }, { anime: "x".repeat(201), song: "", artist: "" }]) expect(parseTypedAnswer(bad)).toBeNull();
  });
});
