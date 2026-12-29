import { tickedTiers, type DifficultyWeights, type EndlessTier } from "./difficultyMix.ts";
import { pickSpaced, type HeardSong, type SpacedSong } from "./endlessSpacing.ts";
import type { ThemeMix } from "./themeMix.ts";
import type { SongRef } from "./songPopularity.ts";
import type { ThemeType } from "./studyFilters.ts";

export type EndlessDifficulty = EndlessTier | "random";

/** Songs still to come that the endless queue keeps ready, and how many it adds at a time. */
export const ENDLESS_AHEAD = 4;
export const ENDLESS_BATCH = 10;
/** Songs outside the library arrive in smaller chunks (feature 128). */
export const ENDLESS_CATALOG_BATCH = 5;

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
  /** Every season of a show shares one; the show itself when left out. */
  series?: string | number;
  title?: string;
  artist?: string | null;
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

interface BatchOptions {
  candidates: EndlessCandidate[];
  /** Only songs with a local file; otherwise streamed songs count too. */
  downloadedOnly?: boolean;
  /** Songs not to give again. */
  queue: number[];
  /** What was played or queued before, oldest first; worked out from the queue when left out. */
  heard?: readonly HeardSong[];
  /** The song after the picked one is hard. */
  hardNext?: boolean;
  count: number;
  cutoffs?: PopularityCutoffs;
  mix?: ThemeMix | null;
  random?: () => number;
}

type LibrarySong = SpacedSong & { candidate: EndlessCandidate };

function prepare(options: BatchOptions): { songs: LibrarySong[]; heard: readonly HeardSong[] } {
  const cutoffs = options.cutoffs ?? DEFAULT_CUTOFFS;
  const all = options.candidates.map((candidate): LibrarySong => ({
    candidate,
    show: candidate.animeId,
    series: candidate.series ?? candidate.animeId,
    artist: candidate.artist ?? null,
    tier: libraryTier(candidate.popularity, cutoffs),
    themeType: candidate.themeType ?? null,
  }));
  const byId = new Map(all.map((song) => [song.candidate.cardId, song]));
  const queued = new Set(options.queue);
  return {
    songs: all.filter(({ candidate }) => (!options.downloadedOnly || candidate.downloaded) && !queued.has(candidate.cardId)),
    heard: options.heard ?? options.queue.flatMap((cardId) => byId.get(cardId) ?? []),
  };
}

/**
 * The next songs of one difficulty (the whole library for Random, or when that
 * band is empty), never one already queued and at most one per show, with a
 * few drawn from anywhere. The spacing rules are pickSpaced's.
 */
export function pickEndlessBatch(options: BatchOptions & { difficulty: EndlessDifficulty }): number[] {
  const { difficulty, count, mix, hardNext } = options;
  const random = options.random ?? Math.random;
  const cutoffs = options.cutoffs ?? DEFAULT_CUTOFFS;
  const { songs, heard: before } = prepare(options);
  const heard = [...before];
  let wild = songs;
  let main = songs.filter(({ candidate }) => inBand(difficulty, candidate.popularity, cutoffs));
  const picked: number[] = [];
  while (picked.length < count) {
    const spacing = { heard, count: 1, mix, hardNext, hardApart: difficulty !== "random" && difficulty !== "hard", random };
    const lists = random() < WILD_SHARE[difficulty] ? [wild, main] : [main, wild];
    const next = lists.map((list) => pickSpaced(list, spacing)[0]).find((song) => song !== undefined);
    if (!next) break;
    picked.push(next.candidate.cardId);
    heard.push(next);
    wild = wild.filter((song) => song.show !== next.show);
    main = main.filter((song) => song.show !== next.show);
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
 * is a plain pickEndlessBatch; several share the songs out by their amounts.
 */
export function pickEndlessSongs(options: BatchOptions & { difficulties: DifficultyWeights | null }): EndlessPick {
  const { difficulties, ...batch } = options;
  const ticked = difficulties ? tickedTiers(difficulties) : [];
  if (!difficulties || ticked.length < 2) return { cardIds: pickEndlessBatch({ ...batch, difficulty: ticked[0] ?? "random" }), dryTiers: [] };
  const { mix, count, random, hardNext } = batch;
  const { songs, heard } = prepare(batch);
  const picked = pickSpaced(songs, { heard, count, mix, tiers: difficulties, hardApart: true, hardNext, random });
  const used = new Set(picked);
  const left = songs.filter((song) => !used.has(song) && (!mix || (song.themeType !== null && mix[song.themeType] > 0)));
  const dryTiers = ticked.filter((tier) => !left.some((song) => song.tier === tier));
  // Nothing ticked has a song left: anything beats a stopped playlist, as with a single empty band.
  return { cardIds: picked.length ? picked.map((song) => song.candidate.cardId) : pickEndlessBatch({ ...batch, difficulty: "random" }), dryTiers };
}
