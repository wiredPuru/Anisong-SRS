import { describe, expect, it } from "vitest";
import { choicePrompt, nameChoices, numberChoices, parseChoiceReply, pickAllowed, pickChoices, pickIsRight, similarity, type ChoiceCandidate } from "./partyChoices.ts";
import { EMPTY_ANSWER_FACTS, type PartyAnswerFacts } from "./partyAnswerFacts.ts";
import type { PartyAnswer } from "./partyGame.ts";
import { EMPTY_DETAILS, type PartyAnimeDetails } from "./partyLightning.ts";

const details = (genres: string[], year = 2015): PartyAnimeDetails => ({ ...EMPTY_DETAILS, genres, year, format: "TV" });
const show = (title: string, genres: string[], year?: number): ChoiceCandidate => ({ title, details: details(genres, year) });

describe("similarity", () => {
  it("scores shared genres above unrelated shows", () => {
    expect(similarity(details(["Action", "Fantasy"]), details(["Action", "Fantasy"]))).toBeGreaterThan(
      similarity(details(["Action", "Fantasy"]), details(["Romance"])),
    );
  });
});

describe("pickChoices", () => {
  const correct = details(["Action", "Fantasy"]);
  const pool = [
    ...Array.from({ length: 14 }, (_, i) => show(`Fantasy ${i}`, ["Action", "Fantasy"])),
    ...Array.from({ length: 10 }, (_, i) => show(`Romance ${i}`, ["Romance"])),
  ];

  it("returns the right title once, with the other options from look-alikes", () => {
    const options = pickChoices("Answer", correct, pool, "token", 4);
    expect(options).toHaveLength(4);
    expect(options.filter((title) => title === "Answer")).toHaveLength(1);
    expect(options.filter((title) => title !== "Answer").every((title) => title.startsWith("Fantasy"))).toBe(true);
  });

  it("is stable for a song and varies between songs", () => {
    expect(pickChoices("Answer", correct, pool, "a")).toEqual(pickChoices("Answer", correct, pool, "a"));
    const orders = new Set(Array.from({ length: 12 }, (_, i) => pickChoices("Answer", correct, pool, `t${i}`).join("|")));
    expect(orders.size).toBeGreaterThan(1);
  });

  it("never repeats the answer or a title", () => {
    const options = pickChoices("Answer", correct, [show("answer", ["Action"]), show("Dup", []), show("dup", []), show("Other", [])], "x", 4);
    expect(new Set(options.map((o) => o.toLowerCase())).size).toBe(options.length);
  });

  it("falls back to random shows when the answer has no details", () => {
    const options = pickChoices("Answer", EMPTY_DETAILS, pool, "x", 4);
    expect(options).toHaveLength(4);
  });

  it("returns fewer options when the library is small", () => {
    expect(pickChoices("Answer", correct, [show("Only", [])], "x", 4)).toHaveLength(2);
  });
});

const answer = (facts: Partial<PartyAnswerFacts> = {}, overrides: Partial<PartyAnswer> = {}): PartyAnswer => ({
  animeTitleEnglish: "Attack on Titan",
  animeTitleRomaji: "Shingeki no Kyojin",
  animeTitleNative: "進撃の巨人",
  songTitle: "Guren no Yumiya",
  artistName: "Linked Horizon",
  themeSlot: "OP1",
  coverImageUrl: null,
  facts: { ...EMPTY_ANSWER_FACTS, ...facts },
  ...overrides,
});

describe("number questions", () => {
  it("counts a year one off and a score five off, and no further", () => {
    const year = numberChoices("year", answer({ year: 2013 }), 2026)!;
    expect([2011, 2012, 2013, 2014, 2015].map((pick) => pickIsRight(year, pick))).toEqual([false, true, true, true, false]);
    const score = numberChoices("score", answer({ averageScore: 80 }), 2026)!;
    expect([74, 75, 85, 86].map((pick) => pickIsRight(score, pick))).toEqual([false, true, true, false]);
  });

  it("takes only whole numbers in range, and always includes the right one", () => {
    const year = numberChoices("year", answer({ year: 2013 }), 2026)!;
    expect([1959, 1960, 2026, 2027, 2013.5].map((pick) => pickAllowed(year, pick))).toEqual([false, true, true, false, false]);
    expect(numberChoices("year", answer({ year: 2027 }), 2026)!.guess!.max).toBe(2027);
    expect(numberChoices("year", answer({ year: 1933 }), 2026)!.guess!.min).toBe(1933);
  });

  it("has no question for a fact the show lacks", () => {
    for (const category of ["year", "score"] as const) expect(numberChoices(category, answer(), 2026)).toBeNull();
  });

  it("takes only the exact option on a multiple choice question", () => {
    const artist = nameChoices("artist", answer(), ["LiSA", "Aimer", "YUI"], [], "t")!;
    expect([0, 1, 2, 3].filter((pick) => pickIsRight(artist, pick))).toEqual([artist.correct]);
    expect(pickAllowed(artist, 4)).toBe(false);
  });
});

describe("nameChoices", () => {
  it("uses Claude's names first and fills gaps from the library", () => {
    const choices = nameChoices("artist", answer(), ["LiSA", "Aimer"], ["YUI", "FLOW"], "t")!;
    expect([...choices.options].sort()).toEqual(["Aimer", "LiSA", "Linked Horizon", "YUI"]);
    expect(choices.options[choices.correct]).toBe("Linked Horizon");
    expect(choices.source).toBe("claude");
    expect(nameChoices("artist", answer(), [], ["YUI", "FLOW", "Aimer"], "t")!.source).toBe("library");
  });

  it("drops decoys that would also be right", () => {
    const titles = nameChoices("title", answer(), ["SHINGEKI NO KYOJIN", "Attack on Titan: Final Season", "Claymore", "claymore!"], ["Berserk", "Gantz"], "t")!;
    expect([...titles.options].sort()).toEqual(["Attack on Titan", "Berserk", "Claymore", "Gantz"]);
    const studios = nameChoices("studio", answer({ studios: ["Wit Studio", "Production I.G"] }), ["Production IG", "Bones", "MAPPA", "Madhouse"], [], "t")!;
    expect([...studios.options].sort()).toEqual(["Bones", "MAPPA", "Madhouse", "Wit Studio"]);
  });

  it("gives nothing without a right answer or any wrong one", () => {
    expect(nameChoices("studio", answer(), ["Bones"], [], "t")).toBeNull();
    expect(nameChoices("artist", answer({}, { artistName: "Unknown Artist" }), ["LiSA"], [], "t")).toBeNull();
    expect(nameChoices("song", answer(), [], ["Guren no Yumiya"], "t")).toBeNull();
  });
});

describe("Claude's reply", () => {
  it("reads the lists out of surrounding text and drops anything that is not a name", () => {
    expect(parseChoiceReply('```json\n{"title":["Claymore",3,""],"song":"no","artist":[" LiSA "]}\n```')).toEqual({
      title: ["Claymore"],
      song: [],
      artist: ["LiSA"],
      studio: [],
    });
  });

  it("takes the corrected answer when Claude writes two", () => {
    const reply = '{"title":["Claymore"]}\n\nWait, corrected:\n{"title":["Berserk"]}';
    expect(parseChoiceReply(reply)?.title).toEqual(["Berserk"]);
    expect(parseChoiceReply('{"title":["Claymore"]} {"title":["Ber')?.title).toEqual(["Claymore"]);
  });

  it("rejects a reply with nothing usable", () => {
    for (const text of ["", "Sorry", "{}", "[]", '{"title":[]}']) expect(parseChoiceReply(text)).toBeNull();
  });

  it("is asked with every right answer in the prompt", () => {
    const prompt = choicePrompt(answer({ studios: ["Wit Studio"] }));
    for (const name of ["Attack on Titan", "Guren no Yumiya", "Linked Horizon", "Wit Studio"]) expect(prompt).toContain(name);
  });
});
