import { describe, expect, it } from "vitest";
import type { ImportBatchResult } from "./importAnimeBatch";
import { showNote, startingSongChoice, summarizeListImport, toggleThemeType } from "./listImport";

it("starts with inserts only when imports already include them", () => {
  expect(startingSongChoice(false).themeTypes).toEqual(["OP", "ED"]);
  expect(startingSongChoice(true).themeTypes).toEqual(["OP", "ED", "IN"]);
});

it("ticks and unticks a kind, keeping the usual order", () => {
  expect(toggleThemeType(["ED"], "OP")).toEqual(["OP", "ED"]);
  expect(toggleThemeType(["OP", "ED", "IN"], "ED")).toEqual(["OP", "IN"]);
  expect(toggleThemeType(["OP"], "OP")).toEqual([]);
});

describe("showNote", () => {
  const show = { titleRomaji: "K-ON!", titleEnglish: "K-ON! Keion", cardCount: 0 };

  it("names the cards already there and the English title when it differs", () => {
    expect(showNote(show, undefined)).toBe("K-ON! Keion");
    expect(showNote({ ...show, cardCount: 2 }, undefined)).toBe("2 cards in your library \u00b7 K-ON! Keion");
    expect(showNote({ ...show, titleEnglish: "K-ON!", cardCount: 1 }, undefined)).toBe("1 card in your library");
  });

  it("says how its import went", () => {
    expect(showNote(show, { added: 3, cards: 3, toDeck: 3 })).toBe("Added 3 cards");
    expect(showNote(show, { added: 0, cards: 2, toDeck: 0 })).toBe("Nothing new to add");
    expect(showNote(show, { added: 0, cards: 2, toDeck: 1 })).toBe("Put 1 card in the deck");
    expect(showNote(show, { added: 0, cards: 0, toDeck: 0 })).toBe("No songs to add");
    expect(showNote(show, "failed")).toBe("Could not be imported, try again");
  });
});

describe("summarizeListImport", () => {
  const result: ImportBatchResult = { done: 3, total: 3, added: 5, addedToDeck: 0, failed: 0, empty: 0, leftOut: 0, current: null, cancelled: false };

  it("keeps a clean run to one sentence", () => {
    expect(summarizeListImport(result)).toBe("Added 5 cards from 3 shows.");
  });

  it("says what happened to the deck", () => {
    const made = { name: "Yui's AniList", created: true };
    expect(summarizeListImport({ ...result, addedToDeck: 7 }, made)).toBe('Added 5 cards from 3 shows. Made the deck "Yui\'s AniList" with 7 cards and added it to My decks.');
    expect(summarizeListImport({ ...result, added: 0 }, made)).toBe("Added 0 cards from 3 shows.");
    expect(summarizeListImport({ ...result, addedToDeck: 1 }, { ...made, created: false })).toBe('Added 5 cards from 3 shows. Put 1 more card in "Yui\'s AniList".');
    expect(summarizeListImport({ ...result, added: 0 }, { ...made, created: false })).toBe('Added 0 cards from 3 shows. "Yui\'s AniList" already had them all.');
  });

  it("names what was left out, empty, failed or not reached", () => {
    expect(summarizeListImport({ ...result, added: 1, leftOut: 1, empty: 1, failed: 2, cancelled: true })).toBe(
      "Added 1 card from 1 show. Left out 1 repeat or other version. 1 show had no songs to add. 2 shows failed and are still ticked, so you can import again. You stopped it early; the shows not reached are still ticked.",
    );
  });
});
