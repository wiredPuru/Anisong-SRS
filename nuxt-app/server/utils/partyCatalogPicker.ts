import type { AnimeSeason } from "../lib/anilist.ts";
import { fetchShowPage } from "../lib/anilistShows.ts";
import { fetchRandomSongs, fetchSongsByMalIds, type AnisongRandomSong } from "../lib/anisongdb.ts";
import { ProviderUnavailableError } from "../lib/graphql.ts";
import { matchesSeasons, typeOfSongType, type AnisongSongFilterOptions } from "./partyCatalogFilters.ts";
import { bandMalIds, columnRange, drawMixed, rankBand, rankIndex, TIER_CELLS, type GridCell, type RankedAnime } from "./partyCatalogGrid.ts";
import { catalogDifficultyRange, type EndlessDifficulty } from "./partyEndless.ts";
import { lazyShowIds } from "./partyShowIds.ts";
import { createShowPool, hasShowFilters, ShowSourceError, type ShowPool } from "./partyShowPool.ts";
import { popularityCutoffs } from "./popularityCutoffs.ts";
import { rankingWithin } from "./popularityRanking.ts";
import type { StudyFilters } from "./studyFilters.ts";

const POOL_TTL_MS = 30 * 60 * 1000;
const RECENT_SHOWS = 60;
const RANKING_WAIT_MS = 3000;
/** Fresh songs left at which a pool loads more in the background. */
const LOW_POOL = 20;
/** Loads tried before a wide search that keeps finding nothing gives up for now. */
const EMPTY_POOL_LOADS = 2;
const ANILIST_RETRY_MS = 60 * 1000;
const RECOVERY_WAIT_MS = 1500;
const MAX_MAL_IDS = 500;

export interface CatalogPickRequest {
  tier: EndlessDifficulty;
  options: AnisongSongFilterOptions;
  /** The host's filters; show filters are matched on AniList, the theme mix per song. */
  filters: StudyFilters | null;
  /** Seasons to check song by song; null when the request's range covers them. */
  seasons: AnimeSeason[] | null;
  /** AMQ song ids already in the queue. */
  queued: ReadonlySet<number>;
  count: number;
  random?: () => number;
}

export interface CatalogPick {
  songs: AnisongRandomSong[];
  /** AnisongDB had no songs at all for any of the tier's cells. */
  noMatch: boolean;
  /** The popularity ranking shaped this pick; false for Random and the guess-rate fallback. */
  usedRanking: boolean;
  /** AniList matched the shows, so every show filter applied. */
  usedShowPool: boolean;
  /** Songs matching the filters, once every match is known. */
  matching: number | null;
  /** Every matching song is already in the queue. */
  usedUp: boolean;
}

// A whole rank band's songs for one cell and filter set, fetched once and drawn from locally.
const pools = new Map<string, { songs: AnisongRandomSong[]; fetchedAt: number }>();
// AniList ids of shows the catalog endless queue added, oldest first.
let recentShows: number[] = [];
let showPool: { key: string; pool: ShowPool } | null = null;
let aniListRetryAt = 0;

/** Forgets pools and recent shows; every endless command starts afresh. */
export function resetCatalogPicker(): void {
  pools.clear();
  showPool = null;
  recentShows = [];
}

/** Remembers the shows of songs that made it into the queue. */
export function noteCatalogShows(songs: AnisongRandomSong[]): void {
  const ids = songs.map((song) => song.aniListId).filter((id): id is number => id !== null);
  recentShows = [...recentShows.filter((id) => !ids.includes(id)), ...ids].slice(-RECENT_SHOWS);
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

async function bandPool(cell: GridCell, ranking: RankedAnime[], options: AnisongSongFilterOptions, now: number): Promise<AnisongRandomSong[]> {
  const key = `${cell.band}/${cell.column}/${JSON.stringify(options)}`;
  const cached = pools.get(key);
  if (cached && now - cached.fetchedAt < POOL_TTL_MS) return cached.songs;
  const band = cell.band === "top500" ? "top500" : "top1000";
  const songs = await fetchSongsByMalIds(bandMalIds(ranking, band), columnRange(cell.column), options);
  pools.set(key, { songs, fetchedAt: now });
  return songs;
}

async function fetchPoolSongs(malIds: number[], options: AnisongSongFilterOptions): Promise<AnisongRandomSong[]> {
  const songs: AnisongRandomSong[] = [];
  for (let start = 0; start < malIds.length; start += MAX_MAL_IDS) {
    // Only the theme type is AnisongDB's to check: AniList already matched the shows.
    songs.push(...(await fetchSongsByMalIds(malIds.slice(start, start + MAX_MAL_IDS), null, { song_types: options.song_types })));
  }
  return songs;
}

// After an outage the AniList client lets one request through and turns away
// any made beside it, so a band loading in parallel waits that one out.
async function throughRecovery<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof ProviderUnavailableError) || error.retryAfterMs > 0) throw error;
    await new Promise((resolve) => setTimeout(resolve, RECOVERY_WAIT_MS));
    return run();
  }
}

/** Long enough for AniList's own cooldown, which starts when the request fails, to be over. */
function retryDelay(error: ShowSourceError): number {
  const asked = error.cause instanceof ProviderUnavailableError ? error.cause.retryAfterMs : 0;
  return Math.max(ANILIST_RETRY_MS, asked) + 1000;
}

function poolFor(request: CatalogPickRequest, filters: StudyFilters): ShowPool {
  const key = JSON.stringify([request.tier, request.options.song_types, filters]);
  if (showPool?.key !== key) {
    const showIds = lazyShowIds(filters);
    const pool = createShowPool({
      filters,
      tier: request.tier,
      cutoffs: popularityCutoffs(),
      fetchPage: (bounds, page) => throughRecovery(async () => fetchShowPage(filters, bounds, page, await showIds())),
      fetchSongs: (malIds) => fetchPoolSongs(malIds, request.options),
      random: request.random,
    });
    showPool = { key, pool };
  }
  return showPool!.pool;
}

async function pickFromShowPool(request: CatalogPickRequest, filters: StudyFilters): Promise<CatalogPick> {
  const { queued, count, random } = request;
  const pool = poolFor(request, filters);
  const left = () => pool.songs.filter((song) => !queued.has(song.annSongId));
  for (let loads = 0; loads < EMPTY_POOL_LOADS && !left().length && !pool.complete(); loads++) await pool.extend();

  const songs = drawMixed(pool.songs, { queued, recentShows, count, mix: filters.themeMix, random });
  const recent = new Set(recentShows);
  const fresh = left().filter((song) => song.aniListId === null || !recent.has(song.aniListId)).length - songs.length;
  // Best effort: a failed refill is retried by the next pick.
  if (fresh < LOW_POOL && !pool.complete()) pool.extend().catch(() => undefined);
  const complete = pool.complete();
  return {
    songs,
    noMatch: complete && !pool.songs.length,
    usedRanking: true,
    usedShowPool: true,
    matching: complete ? pool.songs.length : null,
    usedUp: complete && pool.songs.length > 0 && !songs.length,
  };
}

/**
 * The next catalog songs. With a show filter set, AniList matches the shows and
 * songs come from that pool; without one, or for a minute after AniList fails,
 * the grid below picks them.
 */
export async function pickCatalogSongs(request: CatalogPickRequest, now = Date.now()): Promise<CatalogPick> {
  if (hasShowFilters(request.filters) && now >= aniListRetryAt) {
    try {
      return await pickFromShowPool(request, request.filters);
    } catch (error) {
      if (!(error instanceof ShowSourceError)) throw error;
      aniListRetryAt = now + retryDelay(error);
    }
  }
  return { ...(await pickFromGrid(request, now)), usedShowPool: false, matching: null, usedUp: false };
}

/**
 * The next catalog songs for an endless tier. Each tier is a set of popularity
 * x guess-rate cells; one is tried at random, then the others. Without the
 * ranking (still loading, or AniList down) a tier uses its guess rate alone.
 */
async function pickFromGrid(request: CatalogPickRequest, now: number): Promise<Pick<CatalogPick, "songs" | "noMatch" | "usedRanking">> {
  const { tier, options, seasons, queued, count } = request;
  const random = request.random ?? Math.random;
  const mix = request.filters?.themeMix ?? null;
  const draw = (songs: AnisongRandomSong[]) =>
    drawMixed(
      songs.filter((song) => matchesSeasons(song.animeVintage, seasons)).map((song) => ({ ...song, themeType: typeOfSongType(song.songType) })),
      { queued, recentShows, count, mix, random },
    );
  // A mix needs enough of each type to choose from, however few songs are wanted.
  const ask = Math.max(count * (seasons ? 8 : 4), mix ? 100 : 0);

  const ranking = tier === "random" ? null : await rankingWithin(RANKING_WAIT_MS);
  if (tier === "random" || !ranking) {
    const songs = await fetchRandomSongs(ask, catalogDifficultyRange(tier), options);
    return { songs: draw(songs), noMatch: !songs.length, usedRanking: false };
  }

  const ranks = rankIndex(ranking);
  let anyFound = false;
  for (const cell of shuffled(TIER_CELLS[tier], random)) {
    const songs = cell.band === "rest" ? await fetchRandomSongs(ask, columnRange(cell.column), options) : await bandPool(cell, ranking, options, now);
    // A random draw that happened to land only on top-1000 shows still means the cell has songs.
    if (songs.length) anyFound = true;
    const picked = draw(cell.band === "rest" ? songs.filter((song) => rankBand(song.aniListId, ranks) === "rest") : songs);
    if (picked.length) return { songs: picked, noMatch: false, usedRanking: true };
  }
  return { songs: [], noMatch: !anyFound, usedRanking: true };
}
