import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CUTOFFS, type EndlessCandidate } from "./partyEndless.ts";
import { evenShare, pickCatalogShows, pickLibraryShows } from "./partyLootPick.ts";
import { DEFAULT_LOOT_SETUP, parseLootSetup, parseQuizSize } from "./partyLootSetup.ts";
import { EMPTY_ANSWER_FACTS } from "./partyAnswerFacts.ts";

const POPULAR = 200_000;
const song = (cardId: number, aniListId: number | undefined, title = `Show ${aniListId}`) => ({
  cardId,
  ...(aniListId === undefined ? {} : { aniListId }),
  answer: { animeTitleEnglish: title, animeTitleRomaji: title, animeTitleNative: title, songTitle: "Song", artistName: "Artist", themeSlot: "OP1", coverImageUrl: null, facts: EMPTY_ANSWER_FACTS },
});
/** `shows` shows with three cards each; card 31 is show 3's second. */
const library = (shows: number, popularity: number | null = POPULAR): EndlessCandidate[] =>
  Array.from({ length: shows }, (_, show) => [0, 1, 2].map((n) => ({ cardId: (show + 1) * 10 + n, animeId: show + 1, popularity, downloaded: true, themeType: "OP" as const }))).flat();
const options = { difficulties: null, cutoffs: DEFAULT_CUTOFFS, downloadedOnly: false, mix: null };
const byTitle = (songs: { answer: { animeTitleRomaji: string } }[]) => songs.map(({ answer }) => answer.animeTitleRomaji.toLowerCase());
const resolveAll = (ids: number[]) => ids.map((id) => song(id, Math.floor(id / 10)));

describe("pickLibraryShows", () => {
  it("takes one song per show, up to the count", () => {
    const picked = pickLibraryShows({ ...options, candidates: library(40), count: 30, resolve: resolveAll });
    expect(picked).toHaveLength(30);
    expect(new Set(picked.map((entry) => entry.aniListId)).size).toBe(30);
  });

  it("gives every show there is when more are asked for", () => {
    for (const difficulties of [null, { easy: 1 }, { easy: 1, medium: 1 }]) {
      const picked = pickLibraryShows({ ...options, difficulties, candidates: library(12), count: 60, resolve: resolveAll });
      expect(new Set(picked.map((entry) => entry.aniListId)).size).toBe(12);
      expect(picked).toHaveLength(12);
    }
  });

  it("tries a show's other songs when one has no clip", () => {
    const picked = pickLibraryShows({ ...options, candidates: library(10), count: 10, resolve: (ids) => resolveAll(ids.filter((id) => id % 10 === 2)) });
    expect(picked.map((entry) => entry.cardId % 10)).toEqual(Array(10).fill(2));
  });

  it("counts a series once, and can take any of its seasons' songs", () => {
    const candidates = library(6).map((candidate) => ({ ...candidate, series: candidate.animeId <= 3 ? "Bleach" : `Show ${candidate.animeId}` }));
    const seasons = new Set<number>();
    for (let n = 0; n < 60; n += 1) {
      const picked = pickLibraryShows({ ...options, candidates, count: 20, resolve: resolveAll }).map((entry) => entry.aniListId!);
      expect(picked).toHaveLength(4);
      seasons.add(picked.find((show) => show <= 3)!);
    }
    expect([...seasons].sort()).toEqual([1, 2, 3]);
  });

  it("never goes outside the ticked difficulties", () => {
    const candidates = [...library(5), ...library(10, 1).slice(15)];
    const picked = pickLibraryShows({ ...options, difficulties: { easy: 1 }, candidates, count: 10, resolve: resolveAll });
    expect(picked.map((entry) => entry.aniListId!).every((show) => show <= 5)).toBe(true);
    expect(pickLibraryShows({ ...options, difficulties: { easy: 1 }, candidates: library(5, null), count: 5, resolve: resolveAll })).toEqual([]);
  });
});

describe("pickCatalogShows", () => {
  it("keeps asking until every card has its own show", async () => {
    let next = 0;
    const fetchRound = vi.fn(async (_seen: ReadonlySet<number>, count: number) => ({ songs: Array.from({ length: count }, () => song(-++next, Math.ceil(next / 2))), done: false }));
    const totals: number[] = [];
    const picked = await pickCatalogShows(30, fetchRound, byTitle, (total) => totals.push(total) > 0);
    expect(new Set(picked.map((entry) => entry.aniListId)).size).toBe(30);
    expect(picked).toHaveLength(30);
    expect(totals.at(-1)).toBe(30);
    expect(fetchRound.mock.lastCall![0].has(1)).toBe(true);
  });

  it("sits through repeats of shows it already has until new shows come", async () => {
    // Six rounds of other songs from the same 25 shows, then 25 new shows.
    const rounds = [0, 0, 0, 0, 0, 0, 25];
    let next = 0;
    const fetchRound = async () => {
      const first = rounds.shift() ?? 25;
      return { songs: Array.from({ length: 25 }, (_, n) => song(-++next, first + n + 1)), done: false };
    };
    expect(await pickCatalogShows(50, fetchRound, byTitle, () => true)).toHaveLength(50);
  });

  it("matches shows with no AniList id by title", async () => {
    const picked = await pickCatalogShows(5, async () => ({ songs: [song(-1, undefined, "Kochikame"), song(-2, undefined, "KOCHIKAME")], done: true }), byTitle, () => true);
    expect(picked).toHaveLength(1);
  });

  it("drops a season once a later round shows it belongs with another", async () => {
    const rounds = [[song(-1, 1, "A"), song(-2, 2, "B")], [song(-3, 3, "C")]];
    const learning = (songs: { aniListId?: number }[]) => songs.map(({ aniListId }) => (songs.length > 2 && aniListId === 2 ? "1" : String(aniListId)));
    const picked = await pickCatalogShows(3, async () => ({ songs: rounds.shift() ?? [], done: rounds.length === 0 }), learning, () => true);
    expect(picked.map((entry) => entry.aniListId)).toEqual([1, 3]);
  });

  it("stops when nothing new comes, or when the box was closed", async () => {
    const same = vi.fn(async () => ({ songs: [song(-1, 1)], done: false }));
    expect(await pickCatalogShows(10, same, byTitle, () => true)).toHaveLength(1);
    expect(same).toHaveBeenCalledTimes(4);
    const closed = vi.fn(async () => ({ songs: [song(-1, 1)], done: false }));
    await pickCatalogShows(10, closed, byTitle, () => false);
    expect(closed).toHaveBeenCalledTimes(1);
  });
});

describe("evenShare", () => {
  const bag = (owner: string, size: number) => Array.from({ length: size }, (_, n) => `${owner}${n}`);
  const perOwner = (songs: string[]) => songs.reduce<Record<string, number>>((sums, song) => ({ ...sums, [song[0]!]: (sums[song[0]!] ?? 0) + 1 }), {});

  it("takes the same number from everyone when it can", () => {
    const picked = evenShare(["a", "b", "c", "d", "e"].map((owner) => bag(owner, 10)), 30);
    expect(perOwner(picked)).toEqual({ a: 6, b: 6, c: 6, d: 6, e: 6 });
    expect(new Set(picked).size).toBe(30);
  });

  it("plays all of a small bag and shares the rest between the others", () => {
    expect(perOwner(evenShare([bag("a", 1), bag("b", 10), bag("c", 10)], 11))).toEqual({ a: 1, b: 5, c: 5 });
  });

  it("gives the odd songs to different players, and different songs, from one quiz to the next", () => {
    const quizzes = Array.from({ length: 60 }, () => evenShare([bag("a", 4), bag("b", 4), bag("c", 4)], 4));
    for (const picked of quizzes) expect(Object.values(perOwner(picked)).sort()).toEqual([1, 1, 2]);
    expect(new Set(quizzes.map((picked) => Object.entries(perOwner(picked)).find(([, count]) => count === 2)![0])).size).toBe(3);
    expect(new Set(quizzes.flat()).size).toBe(12);
  });

  it("gives what there is when more is asked for", () => {
    expect(evenShare([bag("a", 2), []], 9)).toHaveLength(2);
    expect(evenShare([], 5)).toEqual([]);
  });
});

describe("parseLootSetup", () => {
  it("keeps a good setup and clamps its numbers", () => {
    expect(parseLootSetup(DEFAULT_LOOT_SETUP)).toEqual(DEFAULT_LOOT_SETUP);
    expect(parseLootSetup({ ...DEFAULT_LOOT_SETUP, towers: 99 })).toMatchObject({ towers: 40 });
    expect(parseLootSetup({ ...DEFAULT_LOOT_SETUP, towers: undefined })).toMatchObject({ towers: DEFAULT_LOOT_SETUP.towers });
    expect(parseLootSetup({ ...DEFAULT_LOOT_SETUP, titles: 9999, carry: 0, seconds: 1, bonus: -3 })).toMatchObject({ titles: 200, carry: 1, seconds: 15, bonus: 0 });
  });

  it("plays everything for a setup saved before the quiz had a size", () => {
    expect(parseLootSetup({ ...DEFAULT_LOOT_SETUP, quiz: undefined })).toMatchObject({ quiz: 0 });
    expect([parseQuizSize(30), parseQuizSize(-4), parseQuizSize(999), parseQuizSize("30"), parseQuizSize(NaN)]).toEqual([30, 0, 200, null, null]);
  });

  it("still reads a setup saved when looting had its own music player choice", () => {
    expect(parseLootSetup({ ...DEFAULT_LOOT_SETUP, musicOnly: true })).toEqual(DEFAULT_LOOT_SETUP);
  });

  it("refuses the wrong kinds of thing", () => {
    for (const bad of [null, 5, {}, { ...DEFAULT_LOOT_SETUP, titles: "60" }, { ...DEFAULT_LOOT_SETUP, songs: null }, { ...DEFAULT_LOOT_SETUP, songs: { ...DEFAULT_LOOT_SETUP.songs, popularity: "loads" } }]) {
      expect(parseLootSetup(bad)).toHaveProperty("error");
    }
  });
});
