import { pickTier, tickedTiers, type DifficultyWeights, type EndlessTier } from "./difficultyMix.ts";
import { pickMixedType, type ThemeMix } from "./themeMix.ts";
import type { SongRef } from "./songPopularity.ts";
import { THEME_TYPES, type ThemeType } from "./studyFilters.ts";

export type EndlessDifficulty = EndlessTier | "random";

/** Songs still to come that the endless queue keeps ready, and how many it adds at a time. */
export const ENDLESS_AHEAD = 4;
export const ENDLESS_BATCH = 10;
/** Songs outside the library arrive in smaller chunks (feature 128). */
export const ENDLESS_CATALOG_BATCH = 5;

const MAX_WINDOW = 60;

/**
 * AnisongDB songDifficulty bands for songs outside the library. The value is
 * AMQ's guess rate, so higher is easier; about 31% of the catalog is 30+ and
 * 8% is 50+, which is why Easy is the narrow band. Random has no range.
 * Feature 128b's grid replaces these once the popularity ranking has loaded.
 */
export function catalogDifficultyRange(difficulty: EndlessDifficulty): { start: number; end: number } | null {
  if (difficulty === "veryEasy" || difficulty === "easy") return { start: 50, end: 100 };
  if (difficulty === "medium") return { start: 30, end: 50 };
  if (difficulty === "hard") return { start: 0, end: 30 };
  return null;
}

/** AniList popularity (users listing a show) at the 500th and 1000th most popular anime. */
export interface PopularityCutoffs {
  top500: number;
  top1000: number;
}

/** Stand-ins until AniList's real cutoffs load; they only need to be roughly right. */
export const DEFAULT_CUTOFFS: PopularityCutoffs = { top500: 90_000, top1000: 55_000 };

/** The share of each difficulty's songs drawn from anywhere, for a little spice. */
const WILD_SHARE: Record<EndlessDifficulty, number> = { veryEasy: 0.1, easy: 0.1, medium: 0.1, hard: 0.25, random: 0 };

export interface EndlessCandidate {
  cardId: number;
  animeId: number;
  /** AniList popularity, null until the Settings AniList backfill has run. */
  popularity: number | null;
  /** Has a local video or audio file. */
  downloaded: boolean;
  /** What the song popularity choice matches on. */
  song?: SongRef;
  /** Only read when a theme mix is set. */
  themeType?: ThemeType | null;
}

/**
 * Easy is the top 500 anime, medium the top 1000, hard everything outside the
 * top 500 (an unknown popularity counts as outside), random is any. Very
 * easy is outside-library only, so a stray one here counts as Easy.
 */
export function inBand(difficulty: EndlessDifficulty, popularity: number | null, cutoffs: PopularityCutoffs): boolean {
  if (difficulty === "random") return true;
  if (difficulty === "veryEasy" || difficulty === "easy") return popularity !== null && popularity >= cutoffs.top500;
  if (difficulty === "medium") return popularity !== null && popularity >= cutoffs.top1000;
  return popularity === null || popularity < cutoffs.top500;
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

interface BatchOptions {
  candidates: EndlessCandidate[];
  /** Only songs with a local file; otherwise streamed songs count too. */
  downloadedOnly?: boolean;
  queue: number[];
  count: number;
  cutoffs?: PopularityCutoffs;
  mix?: ThemeMix | null;
  random?: () => number;
}

/**
 * The next songs for an endless queue: from the chosen difficulty (the whole
 * library for Random, or when that band is empty), never a song already queued, and no show
 * that appeared in the last stretch of the queue. The stretch is most of the
 * band's shows, so a show waits a good while before coming back, and a small
 * band simply gets a shorter wait. At most one song per show per batch. With a
 * theme mix, each song's type is rolled first, among the types that still have
 * a song to give.
 */
export function pickEndlessBatch(options: BatchOptions & { difficulty: EndlessDifficulty }): number[] {
  const { difficulty, queue, count } = options;
  const random = options.random ?? Math.random;
  const candidates = options.downloadedOnly ? options.candidates.filter((candidate) => candidate.downloaded) : options.candidates;
  const cutoffs = options.cutoffs ?? DEFAULT_CUTOFFS;
  const band = candidates.filter((candidate) => inBand(difficulty, candidate.popularity, cutoffs));
  const pool = band.length ? band : candidates;

  const animeOf = new Map(candidates.map((candidate) => [candidate.cardId, candidate.animeId]));
  const showCount = new Set(pool.map((candidate) => candidate.animeId)).size;
  const window = Math.max(1, Math.min(MAX_WINDOW, Math.floor(showCount * 0.7)));
  const recentShows = new Set<number>();
  for (const cardId of queue.slice(-window)) {
    const animeId = animeOf.get(cardId);
    if (animeId !== undefined) recentShows.add(animeId);
  }

  const queued = new Set(queue);
  const main = shuffled(pool, random);
  const wild = shuffled(candidates, random);
  const picked: number[] = [];
  const usable = (candidate: EndlessCandidate) => !queued.has(candidate.cardId) && !recentShows.has(candidate.animeId) && !picked.includes(candidate.cardId);
  while (picked.length < count) {
    const lists = random() < WILD_SHARE[difficulty] ? [wild, main] : [main, wild];
    let wanted = usable;
    if (options.mix) {
      const available = new Set(THEME_TYPES.filter((type) => wild.some((candidate) => candidate.themeType === type && usable(candidate))));
      const type = pickMixedType(options.mix, available, random);
      if (!type) break;
      wanted = (candidate) => candidate.themeType === type && usable(candidate);
    }
    const next = lists.map((list) => list.find(wanted)).find((candidate) => candidate !== undefined);
    if (!next) break;
    picked.push(next.cardId);
    recentShows.add(next.animeId);
  }
  return picked;
}

/** A mix splits the library into bands that do not overlap, so each share holds only its own songs. */
export function libraryTier(popularity: number | null, cutoffs: PopularityCutoffs): EndlessTier {
  if (popularity === null || popularity < cutoffs.top1000) return "hard";
  return popularity >= cutoffs.top500 ? "easy" : "medium";
}

export interface EndlessPick {
  cardIds: number[];
  /** Ticked difficulties with no unqueued song, whose share went elsewhere. */
  dryTiers: EndlessTier[];
}

/**
 * The next songs for any difficulty choice. One difficulty, or Random (null),
 * is a plain pickEndlessBatch; several roll each song's difficulty by weight.
 */
export function pickEndlessSongs(options: BatchOptions & { difficulties: DifficultyWeights | null }): EndlessPick {
  const { difficulties, ...batch } = options;
  const ticked = difficulties ? tickedTiers(difficulties) : [];
  if (!difficulties || ticked.length < 2) return { cardIds: pickEndlessBatch({ ...batch, difficulty: ticked[0] ?? "random" }), dryTiers: [] };
  const mixed = pickAcrossTiers(batch, difficulties, ticked);
  // Nothing ticked has a song left: anything beats a stopped playlist, as with a single empty band.
  return mixed.cardIds.length ? mixed : { ...mixed, cardIds: pickEndlessBatch({ ...batch, difficulty: "random" }) };
}

function pickAcrossTiers(options: BatchOptions, weights: DifficultyWeights, ticked: EndlessTier[]): EndlessPick {
  const { count, mix } = options;
  const random = options.random ?? Math.random;
  const cutoffs = options.cutoffs ?? DEFAULT_CUTOFFS;
  const candidates = options.candidates.filter(
    (candidate) => (!options.downloadedOnly || candidate.downloaded) && (!mix || (candidate.themeType != null && mix[candidate.themeType] > 0)),
  );
  const animeOf = new Map(options.candidates.map((candidate) => [candidate.cardId, candidate.animeId]));
  const queued = new Set(options.queue);
  const bands = ticked.map((tier) => {
    const songs = candidates.filter((candidate) => libraryTier(candidate.popularity, cutoffs) === tier);
    const shows = new Set(songs.map((song) => song.animeId));
    const heard = options.queue.map((cardId) => animeOf.get(cardId)).filter((id): id is number => id !== undefined && shows.has(id));
    // Each band holds shows back by its own size: a wait fit for the whole library would empty a small band.
    return { tier, songs: shuffled(songs.filter((song) => !queued.has(song.cardId)), random), heard, wait: Math.min(MAX_WINDOW, Math.floor(shows.size * 0.7)) };
  });

  const cardIds: number[] = [];
  let lastShow = animeOf.get(options.queue.at(-1) ?? 0);
  while (cardIds.length < count) {
    const usable = new Map(
      bands.map((band) => {
        const waiting = new Set(band.wait ? band.heard.slice(-band.wait) : []);
        return [band.tier, band.songs.filter((song) => song.animeId !== lastShow && !waiting.has(song.animeId))] as const;
      }),
    );
    const tier = pickTier(weights, new Set(ticked.filter((entry) => usable.get(entry)!.length)), random);
    if (!tier) break;
    const songs = usable.get(tier)!;
    const type = mix ? pickMixedType(mix, new Set(songs.map((song) => song.themeType!)), random) : null;
    const next = mix ? songs.find((song) => song.themeType === type)! : songs[0]!;
    const band = bands.find((entry) => entry.tier === tier)!;
    band.songs = band.songs.filter((song) => song !== next);
    band.heard.push(next.animeId);
    lastShow = next.animeId;
    cardIds.push(next.cardId);
  }
  return { cardIds, dryTiers: bands.filter((band) => !band.songs.length).map((band) => band.tier) };
}
