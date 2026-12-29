import { describe, expect, it } from "vitest";
import { catalogDifficultyRange, inBand, libraryTier, pickEndlessBatch, pickEndlessSongs, type EndlessCandidate, type PopularityCutoffs } from "./partyEndless.ts";

const CUTOFFS: PopularityCutoffs = { top500: 100, top1000: 50 };

function library(shows: number, songsPerShow: number, popularity: (show: number) => number | null, offset = 0): EndlessCandidate[] {
  const candidates: EndlessCandidate[] = [];
  for (let show = 1; show <= shows; show++) {
    for (let song = 1; song <= songsPerShow; song++) {
      candidates.push({ cardId: offset + show * 100 + song, animeId: offset + show, popularity: popularity(show), downloaded: song === 1 });
    }
  }
  return candidates;
}

const showOf = (cardId: number) => Math.floor(cardId / 100);

describe("inBand", () => {
  it.each([
    ["easy", 150, true],
    ["easy", 100, true],
    ["easy", 99, false],
    ["easy", null, false],
    ["medium", 60, true],
    ["medium", 49, false],
    ["hard", 99, true],
    ["hard", null, true],
    ["hard", 100, false],
    ["random", null, true],
    ["random", 1000, true],
  ] as const)("%s with popularity %s is %s", (difficulty, popularity, expected) => {
    expect(inBand(difficulty, popularity, CUTOFFS)).toBe(expected);
  });
});

describe("pickEndlessBatch", () => {
  const popular = library(60, 1, () => 500);
  const obscure = library(60, 1, () => 10, 10_000);

  function share(difficulty: "easy" | "medium" | "hard" | "random", candidates: EndlessCandidate[], test: (c: EndlessCandidate) => boolean): number {
    const byId = new Map(candidates.map((c) => [c.cardId, c]));
    let hits = 0;
    let total = 0;
    for (let i = 0; i < 200; i++) {
      for (const id of pickEndlessBatch({ candidates, difficulty, queue: [], count: 10, cutoffs: CUTOFFS })) {
        total++;
        if (test(byId.get(id)!)) hits++;
      }
    }
    return hits / total;
  }

  it("easy is mostly popular shows with a little spice", () => {
    const fraction = share("easy", [...popular, ...obscure], (c) => (c.popularity ?? 0) >= 100);
    expect(fraction).toBeGreaterThan(0.85);
    expect(fraction).toBeLessThan(1);
  });

  it("hard leans on shows outside the top 500", () => {
    const fraction = share("hard", [...popular, ...obscure], (c) => (c.popularity ?? 0) < 100);
    expect(fraction).toBeGreaterThan(0.7);
    expect(fraction).toBeLessThan(0.95);
  });

  it("random does not weight by popularity", () => {
    const fraction = share("random", [...popular, ...obscure], (c) => (c.popularity ?? 0) >= 100);
    expect(fraction).toBeGreaterThan(0.4);
    expect(fraction).toBeLessThan(0.6);
  });

  it("picks one song per show in a batch", () => {
    const picked = pickEndlessBatch({ candidates: library(20, 3, () => 500), difficulty: "easy", queue: [], count: 10, cutoffs: CUTOFFS });
    expect(new Set(picked.map(showOf)).size).toBe(10);
  });

  it("skips songs already queued and shows heard recently", () => {
    const candidates = library(10, 2, () => 500);
    const picked = pickEndlessBatch({ candidates, difficulty: "easy", queue: [101, 201, 301, 401, 501], count: 10, cutoffs: CUTOFFS });
    expect(picked.slice(0, 5).map(showOf).sort((a, b) => a - b)).toEqual([6, 7, 8, 9, 10]);
    expect(picked.slice(5).map(showOf)).toEqual([1, 2, 3, 4, 5]);
    expect(picked.some((id) => [101, 201, 301, 401, 501].includes(id))).toBe(false);
  });

  it("lets the show heard longest ago return first when every show is waiting", () => {
    const candidates = library(4, 3, () => 500);
    const picked = pickEndlessBatch({ candidates, difficulty: "easy", queue: [101, 201, 301, 401], count: 2, cutoffs: CUTOFFS });
    expect(picked.map(showOf).sort()).toEqual([1, 2]);
    expect(picked).not.toContain(101);
  });

  it("falls back to the whole pool when the difficulty has no songs", () => {
    const picked = pickEndlessBatch({ candidates: library(5, 1, () => 500), difficulty: "hard", queue: [], count: 3, cutoffs: CUTOFFS });
    expect(picked).toHaveLength(3);
  });

  it("includes streamed songs unless downloaded-only is on", () => {
    const candidates = library(6, 3, () => 500);
    const downloaded = new Set(candidates.filter((c) => c.downloaded).map((c) => c.cardId));
    const only = pickEndlessBatch({ candidates, difficulty: "easy", downloadedOnly: true, queue: [], count: 6, cutoffs: CUTOFFS });
    expect(only.every((id) => downloaded.has(id))).toBe(true);
    const all = new Set<number>();
    for (let i = 0; i < 30; i++) pickEndlessBatch({ candidates, difficulty: "easy", queue: [], count: 6, cutoffs: CUTOFFS }).forEach((id) => all.add(id));
    expect([...all].some((id) => !downloaded.has(id))).toBe(true);
  });

  it("returns nothing once every song is queued", () => {
    const candidates = library(3, 1, () => 500);
    expect(pickEndlessBatch({ candidates, difficulty: "easy", queue: candidates.map((c) => c.cardId), count: 5, cutoffs: CUTOFFS })).toEqual([]);
  });
});

describe("catalogDifficultyRange", () => {
  it.each([
    ["easy", { start: 50, end: 100 }],
    ["medium", { start: 30, end: 50 }],
    ["hard", { start: 0, end: 30 }],
    ["random", null],
  ] as const)("%s", (difficulty, range) => {
    expect(catalogDifficultyRange(difficulty)).toEqual(range);
  });
});

describe("pickEndlessBatch with a theme mix", () => {
  const typed = (count: number, themeType: "OP" | "ED", from: number): EndlessCandidate[] =>
    Array.from({ length: count }, (_, i) => ({ cardId: from + i, animeId: from + i, popularity: 500, downloaded: true, themeType }));
  const mix = { OP: 70, ED: 30, IN: 0 };

  it("rolls each song's type by the mix", () => {
    const candidates = [...typed(300, "OP", 0), ...typed(900, "ED", 1000)];
    const picked = pickEndlessBatch({ candidates, difficulty: "random", queue: [], count: 300, mix });
    const openings = picked.filter((id) => id < 1000).length;
    expect(openings).toBeGreaterThan(170);
    expect(openings).toBeLessThan(250);
  });

  it("falls back to the other type rather than stopping", () => {
    const candidates = [...typed(1, "OP", 0), ...typed(20, "ED", 1000)];
    expect(pickEndlessBatch({ candidates, difficulty: "random", queue: [], count: 10, mix })).toHaveLength(10);
  });
});

describe("pickEndlessSongs", () => {
  const easy = library(80, 2, () => 500);
  const medium = library(80, 2, () => 60, 10_000);
  const hard = library(80, 2, (show) => (show % 2 ? null : 10), 20_000);
  const all = [...easy, ...medium, ...hard];
  const tierOf = new Map(all.map((c) => [c.cardId, libraryTier(c.popularity, CUTOFFS)]));

  it("splits the library into bands that do not overlap", () => {
    expect([100, 99, 50, 49, null].map((popularity) => libraryTier(popularity, CUTOFFS))).toEqual(["easy", "medium", "medium", "hard", "hard"]);
  });

  it("follows the amounts", () => {
    const tally = { easy: 0, medium: 0, hard: 0, veryEasy: 0 };
    for (let i = 0; i < 200; i++) {
      const { cardIds, dryTiers } = pickEndlessSongs({ candidates: all, difficulties: { easy: 20, medium: 60, hard: 20 }, queue: [], count: 10, cutoffs: CUTOFFS });
      expect(dryTiers).toEqual([]);
      for (const id of cardIds) tally[tierOf.get(id)!]++;
    }
    expect(tally.medium / 2000).toBeGreaterThan(0.55);
    expect(tally.medium / 2000).toBeLessThan(0.65);
    expect(tally.easy / 2000).toBeGreaterThan(0.16);
    expect(tally.easy / 2000).toBeLessThan(0.24);
  });

  it("serves only ticked difficulties, and moves an empty one's share on", () => {
    const { cardIds, dryTiers } = pickEndlessSongs({ candidates: [...easy, ...hard], difficulties: { easy: 10, medium: 90 }, queue: [], count: 20, cutoffs: CUTOFFS });
    expect(cardIds).toHaveLength(20);
    expect(cardIds.every((id) => tierOf.get(id) === "easy")).toBe(true);
    expect(dryTiers).toEqual(["medium"]);
  });

  it("keeps a small band in play instead of holding its shows back as long as a big one's", () => {
    const few = library(4, 40, () => 60, 30_000);
    const queue: number[] = [];
    let fromFew = 0;
    for (let i = 0; i < 15; i++) {
      const { cardIds } = pickEndlessSongs({ candidates: [...easy, ...few], difficulties: { easy: 50, medium: 50 }, queue, count: 10, cutoffs: CUTOFFS });
      queue.push(...cardIds);
      fromFew += cardIds.filter((id) => few.some((c) => c.cardId === id)).length;
    }
    expect(fromFew).toBeGreaterThan(55);
    const shows = queue.map((id) => [...easy, ...few].find((c) => c.cardId === id)!.animeId);
    expect(shows.every((id, i) => id !== shows[i - 1])).toBe(true);
  });

  it("fills in with any song when nothing ticked has one", () => {
    const pick = pickEndlessSongs({ candidates: hard, difficulties: { easy: 50, medium: 50 }, queue: [], count: 5, cutoffs: CUTOFFS });
    expect(pick.cardIds).toHaveLength(5);
    expect(pick.dryTiers).toEqual(["easy", "medium"]);
  });

  it("combines with the theme mix", () => {
    const candidates = all.map((c, i) => ({ ...c, themeType: i % 2 ? ("ED" as const) : ("OP" as const) }));
    const typeOf = new Map(candidates.map((c) => [c.cardId, c.themeType]));
    let mediumOpenings = 0;
    for (let i = 0; i < 200; i++) {
      const { cardIds } = pickEndlessSongs({ candidates, difficulties: { easy: 40, medium: 60 }, mix: { OP: 70, ED: 30, IN: 0 }, queue: [], count: 10, cutoffs: CUTOFFS });
      mediumOpenings += cardIds.filter((id) => tierOf.get(id) === "medium" && typeOf.get(id) === "OP").length;
    }
    expect(mediumOpenings / 2000).toBeGreaterThan(0.37);
    expect(mediumOpenings / 2000).toBeLessThan(0.47);
  });
});
