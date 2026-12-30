import type { AnimeSeason } from "../lib/anilist.ts";
import { fetchShowPage, type ShowIds } from "../lib/anilistShows.ts";
import { fetchRandomSongs, fetchSongsByMalIds, type AnisongRandomSong } from "../lib/anisongdb.ts";
import { ProviderUnavailableError } from "../lib/graphql.ts";
import { matchesSeasons, typeOfSongType, type AnisongSongFilterOptions } from "./partyCatalogFilters.ts";
import { ENDLESS_TIERS, tickedTiers, type DifficultyWeights, type EndlessTier } from "./difficultyMix.ts";
import { bandMalIds, columnRange, currentSeries, drawMixed, rankBand, rankIndex, TIER_CELLS, type GridCell, type RankedAnime } from "./partyCatalogGrid.ts";
import { artistKey, pickEven, SERIES_WAIT, type HeardSong } from "./endlessSpacing.ts";
import { catalogDifficultyRange } from "./partyEndless.ts";
import { lazyShowIds } from "./partyShowIds.ts";
import { createShowPool, hasShowFilters, ShowSourceError, type PoolSongEntry, type ShowPool } from "./partyShowPool.ts";
import { popularityCutoffs } from "./popularityCutoffs.ts";
import { rankingWithin } from "./popularityRanking.ts";
import { EMPTY_STUDY_FILTERS, type StudyFilters } from "./studyFilters.ts";
import type { PopularSongs } from "./songPopularity.ts";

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
  /** The ticked difficulties; null is Random. */
  difficulties: DifficultyWeights | null;
  options: AnisongSongFilterOptions;
  /** The host's filters; show filters are matched on AniList, the theme mix per song. */
  filters: StudyFilters | null;
  /** Only these songs, when the host asked for well-liked ones. */
  popular?: PopularSongs | null;
  /** Seasons to check song by song; null when the request's range covers them. */
  seasons: AnimeSeason[] | null;
  /** AMQ song ids already in the queue. */
  queued: ReadonlySet<number>;
  /** Songs never to give; not checked when a show filter or popularity is set. */
  skip?: (song: AnisongRandomSong) => boolean;
  count: number;
  /** What was played or queued before, oldest first; the shows last handed out when left out. */
  heard?: readonly HeardSong[];
  /** The song after the picked one is hard. */
  hardNext?: boolean;
  seriesOf?: (aniListId: number, title?: string) => string | number;
  random?: () => number;
}

/** A song with the difficulty it was picked for; none for Random. */
export type TieredSong = AnisongRandomSong & { tier?: EndlessTier };

export interface CatalogPick {
  songs: TieredSong[];
  /** AnisongDB had no songs at all for any of the ticked difficulties. */
  noMatch: boolean;
  /** The popularity ranking shaped this pick; false for Random and the guess-rate fallback. */
  usedRanking: boolean;
  /** AniList matched the shows, so every show filter applied. */
  usedShowPool: boolean;
  /** Songs matching the filters, once every match is known. */
  matching: number | null;
  /** Every matching song is already in the queue. */
  usedUp: boolean;
  /** Ticked difficulties this pick looked for, and those with no unqueued song; both empty unless several are ticked. */
  triedTiers: EndlessTier[];
  dryTiers: EndlessTier[];
}

// A whole rank band's songs for one cell and filter set, fetched once and drawn from locally.
const pools = new Map<string, { songs: AnisongRandomSong[]; fetchedAt: number }>();
// AniList ids of shows handed out to something that keeps no history of its own, oldest first.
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

const heardBefore = (request: CatalogPickRequest): readonly HeardSong[] =>
  request.heard ?? recentShows.map((series) => ({ series, artist: null, tier: null, themeType: null }));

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

const isPopular = (popular: PopularSongs, song: AnisongRandomSong) => popular.has({ aniListId: song.aniListId, titles: [song.songTitle] });

/** Asking only for shows with a popular song keeps a pool from filling up with shows that have none. */
function withinPopular(ids: ShowIds, popular: PopularSongs | null | undefined): ShowIds {
  if (!popular) return ids;
  const allowed = new Set(popular.aniListIds);
  return { ...ids, aniListIds: ids.aniListIds ? ids.aniListIds.filter((id) => allowed.has(id)) : popular.aniListIds };
}

function poolFor(request: CatalogPickRequest, filters: StudyFilters): ShowPool {
  const { popular } = request;
  const tiers = request.difficulties && tickedTiers(request.difficulties);
  const key = JSON.stringify([tiers, request.options.song_types, filters, popular?.aniListIds.length ?? null]);
  if (showPool?.key !== key) {
    const showIds = lazyShowIds(filters);
    const pool = createShowPool({
      filters,
      tiers,
      cutoffs: popularityCutoffs(),
      fetchPage: (bounds, page) => throughRecovery(async () => fetchShowPage(filters, bounds, page, withinPopular(await showIds(), popular))),
      fetchSongs: (malIds) => fetchPoolSongs(malIds, request.options),
      accepts: popular ? (song) => isPopular(popular, song) : undefined,
      random: request.random,
    });
    showPool = { key, pool };
  }
  return showPool!.pool;
}

async function pickFromShowPool(request: CatalogPickRequest, filters: StudyFilters): Promise<CatalogPick> {
  const { queued, count, random, difficulties, hardNext, seriesOf = (id) => id } = request;
  const heard = heardBefore(request);
  const pool = poolFor(request, filters);
  const ticked = difficulties ? tickedTiers(difficulties) : [];
  const mixed = ticked.length > 1;
  const left = () => pool.songs.filter((song) => !queued.has(song.annSongId));
  const fresh = () => {
    const songs = left();
    for (const { aniListId, animeRomaji } of songs) if (aniListId !== null) seriesOf(aniListId, animeRomaji);
    const waiting = new Set(heard.slice(-SERIES_WAIT).map((song) => currentSeries(song.series, seriesOf)));
    return songs.filter((song) => song.aniListId === null || !waiting.has(seriesOf(song.aniListId)));
  };
  const dry = () => ticked.filter((tier) => !left().some((song) => song.tier === tier));
  // Only a new pool waits for every ticked tier; later a thin one catches up in the background.
  const isNew = !pool.songs.length;
  for (let loads = 0; loads < EMPTY_POOL_LOADS && !pool.complete(); loads++) {
    const missing = mixed && isNew && loads > 0 ? ticked.filter((tier) => !pool.completeFor(tier) && !fresh().some((song) => song.tier === tier)) : [];
    if (fresh().length && !missing.length) break;
    await pool.extend(missing.length ? missing : undefined);
  }

  const dryTiers = mixed ? dry() : [];
  const songs = drawMixed(pool.songs, { queued, seriesOf, heard, hardNext, stopAtHard: true, count, mix: filters.themeMix, tiers: mixed ? difficulties : null, random });
  refill(pool, fresh().filter((song) => !songs.includes(song)), ticked);
  const complete = pool.complete();
  return {
    songs,
    noMatch: complete && !pool.songs.length,
    usedRanking: true,
    usedShowPool: true,
    matching: complete ? pool.songs.length : null,
    usedUp: complete && pool.songs.length > 0 && !songs.length,
    triedTiers: mixed ? ticked : [],
    dryTiers,
  };
}

// Best effort: a failed refill is retried by the next pick.
function refill(pool: ShowPool, fresh: PoolSongEntry[], ticked: EndlessTier[]): void {
  if (ticked.length < 2) {
    if (fresh.length < LOW_POOL && !pool.complete()) pool.extend().catch(() => undefined);
    return;
  }
  const low = ticked.filter((tier) => !pool.completeFor(tier) && fresh.filter((song) => song.tier === tier).length < LOW_POOL / ticked.length);
  if (low.length) pool.extend(low).catch(() => undefined);
}

/**
 * The next catalog songs. With a show filter or a popularity choice set, AniList matches the shows and
 * songs come from that pool; without one, or for a minute after AniList fails,
 * the grid below picks them.
 */
export async function pickCatalogSongs(request: CatalogPickRequest, now = Date.now()): Promise<CatalogPick> {
  if ((hasShowFilters(request.filters) || request.popular) && now >= aniListRetryAt) {
    try {
      return await pickFromShowPool(request, request.filters ?? EMPTY_STUDY_FILTERS);
    } catch (error) {
      if (!(error instanceof ShowSourceError)) throw error;
      aniListRetryAt = now + retryDelay(error);
    }
  }
  return { ...(await pickFromGrid(request, now)), usedShowPool: false, matching: null, usedUp: false };
}

type GridPick = Pick<CatalogPick, "songs" | "noMatch" | "usedRanking" | "triedTiers" | "dryTiers">;

/**
 * Songs for one tier, or for Random. Each tier is a set of popularity x
 * guess-rate cells; one is tried at random, then the others. Without the
 * ranking (still loading, or AniList down) a tier uses its guess rate alone.
 */
async function pickOneFromGrid(tier: EndlessTier | null, ranking: RankedAnime[] | null, request: CatalogPickRequest, now: number): Promise<{ songs: TieredSong[]; found: boolean }> {
  const { options, seasons, queued, count, popular, seriesOf } = request;
  const heard = heardBefore(request);
  const random = request.random ?? Math.random;
  const mix = request.filters?.themeMix ?? null;
  const draw = (songs: AnisongRandomSong[], freshOnly = false) =>
    drawMixed(
      songs.filter((song) => matchesSeasons(song.animeVintage, seasons) && (!popular || isPopular(popular, song)) && !request.skip?.(song)).map((song) => ({ ...song, themeType: typeOfSongType(song.songType), tier: tier ?? undefined })),
      { queued, seriesOf, heard, freshOnly, count, mix, random },
    );
  // A mix needs enough of each type to choose from, however few songs are wanted.
  const ask = Math.max(count * (seasons ? 8 : 4), mix || popular ? 100 : 0);

  if (!tier || !ranking) {
    const songs = await fetchRandomSongs(ask, catalogDifficultyRange(tier ?? "random"), options);
    return { songs: draw(songs), found: songs.length > 0 };
  }

  const ranks = rankIndex(ranking);
  let found = false;
  let repeats: TieredSong[] = [];
  for (const cell of shuffled(TIER_CELLS[tier], random)) {
    const songs = cell.band === "rest" ? await fetchRandomSongs(ask, columnRange(cell.column), options) : await bandPool(cell, ranking, options, now);
    // A random draw that happened to land only on top-1000 shows still means the cell has songs.
    if (songs.length) found = true;
    const usable = cell.band === "rest" ? songs.filter((song) => rankBand(song.aniListId, ranks) === "rest") : songs;
    const picked = draw(usable, true);
    if (picked.length) return { songs: picked, found: true };
    if (!repeats.length) repeats = draw(usable);
  }
  return { songs: repeats, found };
}

async function pickFromGrid(request: CatalogPickRequest, now: number): Promise<GridPick> {
  const { difficulties } = request;
  const ticked = difficulties ? tickedTiers(difficulties) : [];
  const ranking = ticked.length ? await rankingWithin(RANKING_WAIT_MS) : null;
  if (!difficulties || ticked.length < 2) {
    const { songs, found } = await pickOneFromGrid(ticked[0] ?? null, ranking, request, now);
    return { songs, noMatch: !found, usedRanking: ranking !== null, triedTiers: [], dryTiers: [] };
  }

  const random = request.random ?? Math.random;
  const before = heardBefore(request);
  const { seriesOf = (id) => id } = request;
  const songs: TieredSong[] = [];
  const open = new Set(ticked);
  const given = new Map<EndlessTier, number>();
  let anyFound = false;
  while (songs.length < request.count && open.size) {
    const planned: (EndlessTier | null)[] = [...before.map((song) => song.tier), ...songs.map((song) => song.tier ?? null)];
    const wanted = new Map<EndlessTier, number>();
    for (let i = songs.length; i < request.count; i++) {
      const notHard = new Set([...open].filter((tier) => tier !== "hard"));
      const hardBeside = planned.at(-1) === "hard" || request.hardNext;
      const tier = pickEven(difficulties, ENDLESS_TIERS, hardBeside && notHard.size ? notHard : open, planned, random)!;
      planned.push(tier);
      wanted.set(tier, (wanted.get(tier) ?? 0) + 1);
    }
    for (const [tier, count] of wanted) {
      const queued = new Set([...request.queued, ...songs.map((song) => song.annSongId)]);
      const heard = [...before, ...songs.map((song) => ({ series: song.aniListId === null ? `song:${song.annSongId}` : seriesOf(song.aniListId, song.animeRomaji), artist: artistKey(song.artistName), tier, themeType: typeOfSongType(song.songType) }))];
      const pick = await pickOneFromGrid(tier, ranking, { ...request, count, queued, heard }, now);
      const shows = new Set(songs.map((song) => song.aniListId));
      const fresh = pick.songs.filter((song) => song.aniListId === null || !shows.has(song.aniListId));
      anyFound ||= pick.found;
      given.set(tier, (given.get(tier) ?? 0) + pick.songs.length);
      if (!fresh.length) open.delete(tier);
      songs.push(...fresh);
    }
  }
  return {
    // The songs came in difficulty by difficulty; this puts them in playing order.
    songs: drawMixed(songs.map((song) => ({ ...song, themeType: null })), {
      queued: request.queued, seriesOf, heard: before, hardNext: request.hardNext, stopAtHard: true, count: request.count, mix: null, tiers: difficulties, random,
    }),
    noMatch: !anyFound,
    usedRanking: ranking !== null,
    triedTiers: [...given.keys()],
    dryTiers: [...given].filter(([, count]) => !count).map(([tier]) => tier),
  };
}
