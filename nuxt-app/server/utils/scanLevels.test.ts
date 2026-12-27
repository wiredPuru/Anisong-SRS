import { describe, expect, it } from "vitest";
import { rankBand, rankIndex } from "./partyCatalogGrid.ts";
import { LEVEL_OF_BAND, levelOfTier, parseScanLevels } from "./scanLevels.ts";

describe("scan levels", () => {
  it("goes by the show's popularity rank, an unknown show counting as hard", () => {
    const ranks = rankIndex([[1, 500], [2, 501], [3, 1000], [4, 1001]].map(([aniListId, rank]) => ({ aniListId: aniListId!, malId: null, rank: rank! })));
    expect([1, 2, 3, 4, 99, null].map((id) => LEVEL_OF_BAND[rankBand(id, ranks)])).toEqual(["easy", "medium", "medium", "hard", "hard", "hard"]);
  });

  it("counts very easy as easy", () => {
    expect([levelOfTier("veryEasy"), levelOfTier("medium")]).toEqual(["easy", "medium"]);
  });

  it("reads levels in order without repeats, and refuses anything else", () => {
    expect(parseScanLevels(["hard", "easy", "hard"])).toEqual(["easy", "hard"]);
    expect(parseScanLevels([])).toEqual([]);
    for (const bad of [null, undefined, "hard", ["veryEasy"], [1]]) expect(parseScanLevels(bad)).toBeNull();
  });
});
