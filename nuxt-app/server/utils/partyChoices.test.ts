import { describe, expect, it } from "vitest";
import { choicePrompt, factChoices, nameChoices, parseChoiceReply, pickChoices, rangeOptions, similarity, type ChoiceCandidate } from "./partyChoices.ts";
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

describe("rangeOptions", () => {
  it("gives four side-by-side ranges with the value in exactly one, inside the bounds", () => {
    for (let value = 1960; value <= 2026; value++) {
      for (let i = 0; i < 20; i++) {
        const ranges = rangeOptions(value, 3, 1960, 2026, `s${i}`);
        expect(ranges).toHaveLength(4);
        expect(ranges.filter(({ from, to }) => value >= from && value <= to)).toHaveLength(1);
        expect(ranges[0]!.from).toBeGreaterThanOrEqual(1960);
        expect(ranges[3]!.to).toBeLessThanOrEqual(2026);
        for (let n = 1; n < 4; n++) expect(ranges[n]!.from).toBe(ranges[n - 1]!.to + 1);
      }
    }
  });

  it("puts the right range in every position, and still holds a value past the bounds", () => {
    const positions = new Set(Array.from({ length: 60 }, (_, i) => rangeOptions(2010, 3, 1960, 2026, `p${i}`).findIndex(({ to }) => 2010 <= to)));
    expect(positions).toEqual(new Set([0, 1, 2, 3]));
    expect(rangeOptions(2027, 3, 1960, 2026, "x").at(-1)!.to).toBe(2027);
    expect(rangeOptions(30, 5, 40, 99, "x")[0]!.from).toBe(30);
  });
});

describe("factChoices", () => {
  it("marks the range holding the year and the score", () => {
    const year = factChoices("year", answer({ year: 2013 }), "t", 2026)!;
    const [from, to] = year.options[year.correct]!.split(" to ").map(Number);
    expect(2013 >= from! && 2013 <= to!).toBe(true);
    const score = factChoices("score", answer({ averageScore: 85 }), "t", 2026)!;
    const [low, high] = score.options[score.correct]!.replace("%", "").split(" to ").map(Number);
    expect(85 >= low! && 85 <= high!).toBe(true);
  });

  it("asks the season in calendar order and the format among other formats", () => {
    expect(factChoices("season", answer({ season: "SPRING" }), "t", 2026)).toMatchObject({ options: ["Winter", "Spring", "Summer", "Fall"], correct: 1 });
    const format = factChoices("format", answer({ format: "MOVIE" }), "t", 2026)!;
    expect(format.options[format.correct]).toBe("Movie");
    expect(new Set(format.options).size).toBe(4);
  });

  it("has no question for a fact the show lacks", () => {
    for (const category of ["year", "score", "season", "format"] as const) expect(factChoices(category, answer(), "t", 2026)).toBeNull();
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
