import { describe, expect, it } from "vitest";
import type { PartyQueueItem } from "./partyGame.ts";
import { categoryFilters, categoryLabel, findTeamSongs, parseTeamEventSetup, SURPRISES, type FindSongs } from "./partyTeamSongs.ts";
import { EMPTY_STUDY_FILTERS } from "./studyFilters.ts";

const CHOICES = { difficulties: null, downloadedOnly: false, outsideLibrary: true, popularity: "liked" as const, deckId: null, filters: { ...EMPTY_STUDY_FILTERS, yearMin: 2010, yearMax: 2019, genresInclude: ["Action"], formats: ["TV"], themeTypes: ["OP" as const] } };

describe("parseTeamEventSetup", () => {
  it("takes any genre, tag or decade, or a surprise", () => {
    expect(parseTeamEventSetup({ category: { kind: "tag", name: " Idol " }, songs: 10, perTeam: 2 })).toEqual({ category: { kind: "tag", name: "Idol" }, songs: 10, perTeam: 2 });
    expect(parseTeamEventSetup({ category: null, songs: 500, perTeam: 1 })).toEqual({ category: null, songs: 50, perTeam: 2 });
    expect(parseTeamEventSetup({ category: { kind: "decade", from: 1990 }, songs: 3, perTeam: 3 })).toMatchObject({ category: { from: 1990 } });
  });

  it("refuses anything else", () => {
    for (const setup of [null, {}, { songs: 1, perTeam: 2 }, { category: { kind: "decade", from: 1995 }, songs: 1, perTeam: 2 }, { category: { kind: "genre", name: " " }, songs: 1, perTeam: 2 }, { category: null, songs: "9", perTeam: 2 }]) {
      expect(parseTeamEventSetup(setup)).toHaveProperty("error");
    }
  });
});

it("puts the category in place of the endless genres, tags and years only", () => {
  const isekai = categoryFilters(CHOICES.filters, { kind: "tag", name: "Isekai" });
  expect(isekai).toMatchObject({ yearMin: null, yearMax: null, genresInclude: [], tagsInclude: ["Isekai"], formats: ["TV"], themeTypes: ["OP"] });
  expect(categoryFilters(null, { kind: "decade", from: 1990 })).toMatchObject({ yearMin: 1990, yearMax: 1999, tagsInclude: [] });
});

describe("findTeamSongs", () => {
  /** Only these categories have songs. */
  const library = (counts: Record<string, number>, asked: string[] = []): FindSongs => async ({ titles, songs }) => {
    const { tagsInclude, genresInclude, yearMin } = songs.filters!;
    const label = tagsInclude[0] ?? genresInclude[0] ?? `${yearMin}s`;
    asked.push(label);
    return Array.from({ length: Math.min(titles, counts[label] ?? 0) }, (_, cardId) => ({ cardId }) as PartyQueueItem);
  };

  it("keeps the other endless choices, and takes what a picked category has", async () => {
    const seen: unknown[] = [];
    const find: FindSongs = async (setup) => (seen.push(setup), [{ cardId: 1 } as PartyQueueItem]);
    const found = await findTeamSongs({ category: { kind: "genre", name: "Mecha" }, songs: 10 }, CHOICES, find, () => true);
    expect(found!.songs).toHaveLength(1);
    expect(seen).toMatchObject([{ titles: 10, songs: { outsideLibrary: true, popularity: "liked", filters: { genresInclude: ["Mecha"], formats: ["TV"] } } }]);
  });

  it("skips surprises without enough songs", async () => {
    for (let n = 0; n < 10; n += 1) {
      const found = await findTeamSongs({ category: null, songs: 10 }, CHOICES, library({ Horror: 9, Sports: 10 }), () => true);
      expect(categoryLabel(found!.category)).toBe("Sports");
    }
    const asked: string[] = [];
    expect(await findTeamSongs({ category: null, songs: 10 }, CHOICES, library({}, asked), () => true)).toBeNull();
    expect(asked.sort()).toEqual(SURPRISES.map(categoryLabel).sort());
  });

  it("does not repeat the last surprise while another will do, and stops once called off", async () => {
    for (let n = 0; n < 20; n += 1) {
      const found = await findTeamSongs({ category: null, songs: 1 }, CHOICES, library({ Horror: 1, Sports: 1 }), () => true, { lastLabel: "Sports" });
      expect(categoryLabel(found!.category)).toBe("Horror");
    }
    const asked: string[] = [];
    await findTeamSongs({ category: null, songs: 10 }, CHOICES, library({}, asked), () => false);
    expect(asked).toHaveLength(1);
  });
});
