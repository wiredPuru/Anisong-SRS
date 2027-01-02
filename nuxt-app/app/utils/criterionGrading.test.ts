import { describe, expect, it } from "vitest";
import {
  GRADING_CRITERIA,
  buildCriterion,
  categoryLock,
  toggleGradingCategory,
  criterionCategories,
  describeCriterion,
  keptProgressNote,
  gradeTypedRound,
  missedCategories,
  overallResult,
  requiredCategories,
  visibleAnswerCategories,
} from "./criterionGrading";

describe("criterionCategories / buildCriterion", () => {
  it.each(GRADING_CRITERIA)("%s round-trips", (criterion) => {
    expect(buildCriterion(criterionCategories(criterion))).toBe(criterion);
  });

  it("orders any input canonically and de-duplicates", () => {
    expect(buildCriterion(["artist", "slot", "title", "slot"])).toBe("title+slot+artist");
  });

  it("returns null for an empty set, and takes the OP/ED number without the title", () => {
    expect(buildCriterion([])).toBeNull();
    expect(buildCriterion(["slot"])).toBe("slot");
    expect(buildCriterion(["artist", "song", "slot"])).toBe("song+slot+artist");
  });
});

describe("requiredCategories", () => {
  it.each([
    ["title", { anime: true, songName: false, themeSlot: false, artist: false }],
    ["song", { anime: false, songName: true, themeSlot: false, artist: false }],
    ["artist", { anime: false, songName: false, themeSlot: false, artist: true }],
    ["slot", { anime: false, songName: false, themeSlot: true, artist: false }],
    ["title+song", { anime: true, songName: true, themeSlot: false, artist: false }],
    ["title+slot", { anime: true, songName: false, themeSlot: true, artist: false }],
    ["title+artist", { anime: true, songName: false, themeSlot: false, artist: true }],
    ["song+artist", { anime: false, songName: true, themeSlot: false, artist: true }],
    ["title+song+slot", { anime: true, songName: true, themeSlot: true, artist: false }],
    ["title+song+artist", { anime: true, songName: true, themeSlot: false, artist: true }],
    ["title+slot+artist", { anime: true, songName: false, themeSlot: true, artist: true }],
    ["title+song+slot+artist", { anime: true, songName: true, themeSlot: true, artist: true }],
  ] as const)("%s requires %j", (criterion, expected) => {
    expect(requiredCategories(criterion)).toEqual(expected);
  });
});

describe("gradeTypedRound", () => {
  const allRight = { anime: "pass", song: true, themeSlot: true, artist: true } as const;
  const allBlank = { anime: null, song: null, themeSlot: null, artist: null } as const;
  const allWrong = { anime: "fail", song: false, themeSlot: false, artist: false } as const;

  it.each(GRADING_CRITERIA)("%s gets one result for each thing asked and none for the rest", (asked) => {
    const every = (result: "pass" | "fail") => Object.fromEntries(criterionCategories(asked).map((category) => [category, result]));
    expect(gradeTypedRound(asked, allRight)).toEqual(every("pass"));
    expect(gradeTypedRound(asked, allBlank)).toEqual(every("fail"));
    expect(gradeTypedRound(asked, allWrong)).toEqual(every("fail"));
  });

  it("marks each part by itself", () => {
    expect(gradeTypedRound("title+artist", { ...allRight, artist: false })).toEqual({ title: "pass", artist: "fail" });
    expect(gradeTypedRound("title+song+slot", { ...allBlank, themeSlot: true })).toEqual({ title: "fail", song: "fail", slot: "pass" });
  });
});

describe("overallResult / missedCategories", () => {
  it("is right only when everything was", () => {
    expect(overallResult({ title: "pass", artist: "pass" })).toBe("pass");
    expect(overallResult({ title: "pass", artist: "fail" })).toBe("fail");
  });

  it("lists what was missed in the usual order", () => {
    expect(missedCategories({ artist: "fail", title: "fail", song: "pass" })).toEqual(["title", "artist"]);
    expect(missedCategories({ song: "pass" })).toEqual([]);
  });
});

describe("describeCriterion", () => {
  it("keeps the exact strings Study showed before feature 72", () => {
    expect(describeCriterion("song")).toEqual({
      chip: "Song name",
      prompt: "Grade yourself on the song name",
      track: "Song",
      spoken: "the song name",
    });
    expect(describeCriterion("title+song")).toEqual({
      chip: "Anime + song",
      prompt: "Grade yourself on the anime and the song name",
      track: "Anime + song",
      spoken: "the anime and the song name",
    });
  });

  it("names the OP/ED number by itself", () => {
    expect(describeCriterion("slot")).toMatchObject({ chip: "OP/ED number", track: "OP/ED", spoken: "the OP/ED number" });
  });

  it("names a single new category", () => {
    expect(describeCriterion("artist")).toEqual({
      chip: "Artist",
      prompt: "Grade yourself on the artist",
      track: "Artist",
      spoken: "the artist",
    });
  });

  it("names three and four categories", () => {
    expect(describeCriterion("title+slot+artist")).toEqual({
      chip: "Anime + OP/ED + artist",
      prompt: "Grade yourself on the anime, the OP/ED number and the artist",
      track: "Anime + OP/ED + artist",
      spoken: "the anime, the OP/ED number and the artist",
    });
    expect(describeCriterion("title+song+slot+artist").chip).toBe("Anime + song + OP/ED + artist");
  });
});

describe("visibleAnswerCategories", () => {
  const storedCombinations = [
    { anime: true, themeSlot: false, songName: false, artist: false },
    { anime: true, themeSlot: true, songName: false, artist: false },
    { anime: true, themeSlot: false, songName: true, artist: true },
    { anime: true, themeSlot: true, songName: true, artist: true },
  ];

  it.each(storedCombinations)("title echoes the stored bonuses %j", (stored) => {
    expect(visibleAnswerCategories("title", "title", stored)).toEqual(stored);
  });

  it.each([
    ["song", { anime: false, themeSlot: false, songName: true, artist: false }],
    ["artist", { anime: false, themeSlot: false, songName: false, artist: true }],
    ["title+song", { anime: true, themeSlot: false, songName: true, artist: false }],
    ["title+slot", { anime: true, themeSlot: true, songName: false, artist: false }],
    ["title+song+slot+artist", { anime: true, themeSlot: true, songName: true, artist: true }],
  ] as const)("%s shows exactly its required categories whatever is stored", (criterion, expected) => {
    for (const stored of storedCombinations) {
      expect(visibleAnswerCategories(criterion, criterion, stored)).toEqual(expected);
    }
  });

  it("asks a mixed deck's card only for what is due, with no bonuses", () => {
    const stored = { anime: true, themeSlot: true, songName: true, artist: true };
    expect(visibleAnswerCategories("title+artist", "title", stored)).toEqual({ anime: true, themeSlot: false, songName: false, artist: false });
    expect(visibleAnswerCategories("title+artist", "artist", stored)).toEqual({ anime: false, themeSlot: false, songName: false, artist: true });
  });

  it("never hands back the stored object itself", () => {
    const stored = { anime: true, themeSlot: true, songName: true, artist: true };
    expect(visibleAnswerCategories("title", "title", stored)).not.toBe(stored);
  });
});

describe("toggleGradingCategory", () => {
  it.each([
    [["title"], "song", ["title", "song"]],
    [["artist"], "title", ["title", "artist"]],
    [["song"], "slot", ["song", "slot"]],
    [["title", "slot", "artist"], "title", ["slot", "artist"]],
    [["title", "slot"], "slot", ["title"]],
    [["title"], "title", []],
  ] as const)("%j with %s flipped is %j", (checked, category, expected) => {
    expect(toggleGradingCategory(checked, category)).toEqual(expected);
  });
});

describe("categoryLock", () => {
  it("lets a deck graded on something else decide everything", () => {
    expect(categoryLock("created", "song")).toBe("deck");
    expect(categoryLock("artist", "title+slot+artist")).toBe("deck");
  });

  it("only locks the anime row for a deck graded on the title", () => {
    expect(categoryLock("anime", "title")).toBe("anime");
    expect(categoryLock("created", "title")).toBe("anime");
  });

  it("leaves Study all to the player, even on a non-title track", () => {
    expect(categoryLock("all", "song+artist")).toBe("none");
    expect(categoryLock(null, "title")).toBe("none");
  });
});

describe("keptProgressNote", () => {
  it("is not there when no other version of the deck uses its progress", () => {
    expect(keptProgressNote("title+artist", [])).toBeNull();
  });

  it("names the parts that keep their progress", () => {
    expect(keptProgressNote("title+artist", ["title"])).toEqual({
      note: "The anime keeps its progress, because another version of this deck is using it.",
      everything: false,
    });
    expect(keptProgressNote("title+song+artist", ["title", "song"])?.note).toBe(
      "The anime and the song name keep their progress, because another version of this deck is using it.",
    );
  });

  it("says when there is nothing left to start", () => {
    expect(keptProgressNote("title", ["title"])?.everything).toBe(true);
  });
});
