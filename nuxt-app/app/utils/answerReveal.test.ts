import { describe, expect, it } from "vitest";
import { AFTER_ANSWERS, ANSWER_CARD_THEMES, parseAfterAnswer, parseAnswerCardTheme } from "../../server/utils/afterAnswer";
import { answerCardLook, answerFromCard, cardLayout, dragCardSize, otherTitles, parseCardSize } from "./answerReveal";
import { APP_THEME_IDS } from "./appTheme";
import { PARTY_THEME_IDS } from "./partyThemes";
import { revealFactLine } from "./partyRevealFacts";

const card = {
  animeTitleEnglish: "A Lull in the Sea", animeTitleRomaji: "Nagi no Asu kara", animeTitleNative: "凪のあすから",
  songTitle: "ebb and flow", artistName: "Ray", themeSlot: "OP2", animeCoverImageUrl: "/cover.jpg",
  animeYear: 2013, animeSeason: "FALL", animeFormat: "TV", animeAverageScore: 78, animeStudios: ["P.A.WORKS"],
  animeTags: [{ name: "Mermaid", rank: 85 }, { name: "Coming of Age", rank: 92 }, { name: "Idol", rank: 10 }],
};

describe("answerCardLook", () => {
  it("has a look for every app theme, and keeps a picked one", () => {
    for (const id of APP_THEME_IDS) expect(PARTY_THEME_IDS).toContain(answerCardLook("match", id).id);
    expect(answerCardLook("match", "christmas").id).toBe("christmas");
    expect(answerCardLook("glass", "christmas").id).toBe("glass");
  });
});

describe("answerFromCard", () => {
  it("carries the show's facts and only its central tags", () => {
    const answer = answerFromCard(card);
    expect(revealFactLine(answer.facts)).toBe("Fall 2013 · TV · P.A.WORKS · 78%");
    expect(answer.facts.tags).toEqual(["Coming of Age", "Mermaid"]);
    expect(answer.coverImageUrl).toBe("/cover.jpg");
  });

  it("leaves out facts a show does not have", () => {
    const answer = answerFromCard({ ...card, animeYear: null, animeSeason: null, animeFormat: null, animeAverageScore: null, animeStudios: [], animeTags: [] });
    expect(revealFactLine(answer.facts)).toBe("");
    expect(answer.facts.tags).toEqual([]);
  });
});

describe("otherTitles", () => {
  it("never repeats a title", () => {
    expect(otherTitles(card)).toEqual({ romaji: "Nagi no Asu kara", native: "凪のあすから" });
    expect(otherTitles({ animeTitleEnglish: "K-On!", animeTitleRomaji: "K-On!", animeTitleNative: "K-On!" })).toEqual({ romaji: null, native: null });
    expect(otherTitles({ animeTitleEnglish: "WITCH WATCH", animeTitleRomaji: "Witch Watch", animeTitleNative: "ウィッチウォッチ" })).toEqual({ romaji: null, native: "ウィッチウォッチ" });
  });
});

describe("card size", () => {
  const card = { width: 1000, height: 100 };

  it("follows the pointer in, and up once the strip is full width", () => {
    expect(dragCardSize(1, -100, 10, card)).toBeCloseTo(0.8);
    expect(dragCardSize(1, 5, 50, card)).toBeCloseTo(1.5);
    expect(dragCardSize(1, 0, 0, card)).toBe(1);
  });

  it("stays within its limits", () => {
    expect(dragCardSize(1, 0, 900, card)).toBe(2);
    expect(dragCardSize(1, -2000, 0, card)).toBe(0.5);
    expect(dragCardSize(1.2, 50, 50, { width: 0, height: 0 })).toBe(1.2);
  });

  it("never draws wider than the picture, or taller than its room", () => {
    for (const size of [0.5, 1, 1.6, 2]) {
      const { widthPercent, scale } = cardLayout(size, 100, 400);
      expect(widthPercent * scale).toBeLessThanOrEqual(100.001);
    }
    expect(cardLayout(0.5, 100, 400)).toEqual({ widthPercent: 100, scale: 0.5 });
    expect(cardLayout(2, 100, 400)).toEqual({ widthPercent: 50, scale: 2 });
    expect(300 * cardLayout(2, 300, 400).scale).toBeCloseTo(400);
  });

  it("reads a saved size, and falls back to normal", () => {
    expect(parseCardSize("1.4")).toBe(1.4);
    for (const raw of [null, "", "big", "0", "99"]) expect(parseCardSize(raw)).toBe(1);
  });
});

describe("the setting", () => {
  it("offers every party theme plus matching the app", () => {
    expect([...ANSWER_CARD_THEMES]).toEqual(["match", ...PARTY_THEME_IDS]);
  });

  it("refuses anything else", () => {
    for (const value of AFTER_ANSWERS) expect(parseAfterAnswer(value)).toBe(value);
    for (const value of [undefined, null, true, "", "Card"]) expect(parseAfterAnswer(value)).toBeNull();
    expect(parseAnswerCardTheme("moe")).toBe("moe");
    expect(parseAnswerCardTheme("pastel")).toBeNull();
  });
});
