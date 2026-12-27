import type { CatalogShow, PopularityBounds, ShowPage } from "../lib/anilistShows.ts";
import type { AnisongRandomSong } from "../lib/anisongdb.ts";
import type { EndlessTier } from "./difficultyMix.ts";
import { TIER_CELLS, type GroupedSong, type GuessColumn, type RankBand } from "./partyCatalogGrid.ts";
import type { PopularityCutoffs } from "./partyEndless.ts";
import type { StudyFilters } from "./studyFilters.ts";
import { typeOfSongType } from "./partyCatalogFilters.ts";

type PoolBand = RankBand | "any";

const PAGES_SINGLE_BAND = 5;
const PAGES_PER_BAND = 2;
const MAX_ROUNDS = 4;
// AniList stops at 5000 results; the two top bands hold about 500 shows each,
// with room for cutoffs that are only estimates.
const LAST_PAGE = 100;
const LAST_PAGE_TOP_BAND = 20;

export function bandBounds(band: PoolBand, cutoffs: PopularityCutoffs): PopularityBounds {
  if (band === "top500") return { min: cutoffs.top500, max: null };
  if (band === "top1000") return { min: cutoffs.top1000, max: cutoffs.top500 - 1 };
  if (band === "rest") return { min: null, max: cutoffs.top1000 - 1 };
  return { min: null, max: null };
}

export function hasShowFilters(filters: StudyFilters | null): filters is StudyFilters {
  if (!filters) return false;
  if (filters.listSource !== null) return true;
  return [filters.yearMin, filters.yearMax, filters.scoreMin, filters.scoreMax].some((bound) => bound !== null)
    || [filters.seasons, filters.formats, filters.studios, filters.genresInclude, filters.genresExclude, filters.tagsInclude, filters.tagsExclude].some((list) => list.length > 0);
}

function within(value: number | null, min: number | null, max: number | null): boolean {
  if (min === null && max === null) return true;
  return value !== null && (min === null || value >= min) && (max === null || value <= max);
}

/** Study's filter rules on an AniList show, except studio and list, which the ids asked for already cover: an unknown value never passes an active filter. */
export function showMatches(show: CatalogShow, filters: StudyFilters): boolean {
  const hasTag = (name: string) => show.tags.some((tag) => tag.name === name && tag.rank >= filters.tagMinRank);
  return within(show.year, filters.yearMin, filters.yearMax)
    && within(show.averageScore, filters.scoreMin, filters.scoreMax)
    && (!filters.seasons.length || (show.season !== null && filters.seasons.includes(show.season)))
    && (!filters.formats.length || (show.format !== null && (filters.formats as string[]).includes(show.format)))
    && filters.genresInclude.every((genre) => show.genres.includes(genre))
    && !filters.genresExclude.some((genre) => show.genres.includes(genre))
    && filters.tagsInclude.every(hasTag)
    && !filters.tagsExclude.some(hasTag);
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export interface PageSampler {
  /** Up to `wanted` more random pages of shows. */
  next(wanted: number): Promise<CatalogShow[]>;
  /** Every page has been handed out. */
  complete(): boolean;
}

/**
 * Reads random pages of a result without knowing its length: AniList's own
 * page counts are wrong, so an empty page lowers the known end instead. The
 * first page settles a short result at once; in a long one it is held back, or
 * the most popular shows would be in every pool.
 */
export function createPageSampler(
  fetchPage: (page: number) => Promise<ShowPage>,
  options: { lastPage?: number; random?: () => number } = {},
): PageSampler {
  const random = options.random ?? Math.random;
  const seen = new Set<number>();
  let last = options.lastPage ?? LAST_PAGE;
  let firstPage: CatalogShow[] | null = null;

  const unseen = () => Array.from({ length: last }, (_, i) => i + 1).filter((page) => !seen.has(page));

  async function read(page: number): Promise<CatalogShow[]> {
    const { shows, hasNextPage } = await fetchPage(page);
    seen.add(page);
    if (!shows.length) last = Math.min(last, Math.max(1, page - 1));
    else if (!hasNextPage) last = Math.min(last, page);
    return shows;
  }

  function releaseFirstPage(): CatalogShow[] {
    const shows = firstPage ?? [];
    firstPage = null;
    return shows;
  }

  return {
    async next(wanted) {
      if (!seen.has(1)) firstPage = await read(1);
      const shows: CatalogShow[] = [];
      let found = 0;
      for (let round = 0; round < MAX_ROUNDS && found < wanted; round++) {
        const pages = shuffled(unseen(), random).slice(0, wanted - found);
        if (!pages.length) break;
        for (const result of await Promise.all(pages.map(read))) {
          if (!result.length) continue;
          found++;
          shows.push(...result);
        }
      }
      if (!unseen().length || !shows.length) shows.push(...releaseFirstPage());
      return shows;
    },
    complete: () => seen.has(1) && !unseen().length && firstPage === null,
  };
}

function bandOf(popularity: number, cutoffs: PopularityCutoffs): RankBand {
  if (popularity >= cutoffs.top500) return "top500";
  return popularity >= cutoffs.top1000 ? "top1000" : "rest";
}

function columnOf(guessRate: number | null): GuessColumn {
  if (guessRate === null) return "mid";
  if (guessRate >= 50) return "high";
  return guessRate >= 30 ? "mid" : "low";
}

export type PoolSongEntry = AnisongRandomSong & GroupedSong;

/** AniList could not answer, as opposed to AnisongDB. */
export class ShowSourceError extends Error {}

export interface ShowPool {
  readonly songs: PoolSongEntry[];
  /** Every matching show is in the pool. */
  complete(): boolean;
  /** Every show that could hold a song of this difficulty is in the pool. */
  completeFor(tier: EndlessTier): boolean;
  /** Loads more shows and their songs, for these difficulties only when named; calls made while one runs share it. */
  extend(only?: readonly EndlessTier[]): Promise<void>;
}

export function createShowPool(options: {
  filters: StudyFilters;
  /** Null takes songs of any difficulty. */
  tiers: readonly EndlessTier[] | null;
  cutoffs: PopularityCutoffs;
  fetchPage: (bounds: PopularityBounds, page: number) => Promise<ShowPage>;
  fetchSongs: (malIds: number[]) => Promise<AnisongRandomSong[]>;
  /** Which of those songs may be used; every one when left out. */
  accepts?: (song: AnisongRandomSong) => boolean;
  random?: () => number;
}): ShowPool {
  const { filters, tiers, cutoffs } = options;
  const cells = tiers?.flatMap((tier) => TIER_CELLS[tier].map((cell) => ({ ...cell, tier }))) ?? null;
  const bands: PoolBand[] = cells ? [...new Set(cells.map((cell) => cell.band))] : ["any"];
  const samplers = bands.map((band) => ({
    band,
    sampler: createPageSampler((page) => options.fetchPage(bandBounds(band, cutoffs), page), {
      lastPage: band === "top500" || band === "top1000" ? LAST_PAGE_TOP_BAND : LAST_PAGE,
      random: options.random,
    }),
  }));
  const samplersFor = (only: readonly EndlessTier[]) => {
    const wanted = new Set<PoolBand>(only.flatMap((tier) => TIER_CELLS[tier].map((cell) => cell.band)));
    return samplers.filter(({ band }) => band === "any" || wanted.has(band));
  };
  const pagesEach = bands.length === 1 ? PAGES_SINGLE_BAND : PAGES_PER_BAND;
  const songs: PoolSongEntry[] = [];
  const songIds = new Set<number>();
  // Shows AniList gave whose songs are still to be fetched; they outlive a failed AnisongDB call.
  let waiting = new Map<number, CatalogShow>();
  let running: Promise<void> | null = null;

  function add(song: AnisongRandomSong, show: CatalogShow): void {
    if (songIds.has(song.annSongId) || options.accepts?.(song) === false) return;
    const band = bandOf(show.popularity, cutoffs);
    const column = columnOf(song.guessRate);
    const cell = cells?.find((entry) => entry.band === band && entry.column === column);
    if (cells && !cell) return;
    songIds.add(song.annSongId);
    songs.push({ ...song, themeType: typeOfSongType(song.songType), tier: cell?.tier, group: cells ? `${band}/${column}` : undefined });
  }

  async function load(only?: readonly EndlessTier[]): Promise<void> {
    try {
      const batches = await Promise.all((only ? samplersFor(only) : samplers).map(({ sampler }) => (sampler.complete() ? [] : sampler.next(pagesEach))));
      for (const show of batches.flat()) {
        if (show.malId !== null && showMatches(show, filters)) waiting.set(show.aniListId, show);
      }
    } catch (error) {
      throw new ShowSourceError("AniList could not list matching shows", { cause: error });
    }
    if (!waiting.size) return;
    const shows = waiting;
    const found = await options.fetchSongs([...shows.values()].map((show) => show.malId!));
    waiting = new Map();
    for (const song of found) {
      const show = song.aniListId === null ? undefined : shows.get(song.aniListId);
      if (show) add(song, show);
    }
  }

  return {
    songs,
    complete: () => !waiting.size && samplers.every(({ sampler }) => sampler.complete()),
    completeFor: (tier) => !waiting.size && samplersFor([tier]).every(({ sampler }) => sampler.complete()),
    extend(only) {
      running ??= load(only).finally(() => {
        running = null;
      });
      return running;
    },
  };
}
