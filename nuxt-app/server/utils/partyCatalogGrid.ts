import type { EndlessTier } from "./difficultyMix.ts";
import { artistKey, pickSpaced, type SpacingOptions } from "./endlessSpacing.ts";
import type { ThemeType } from "./studyFilters.ts";

/** AniList global popularity: the top 500, 501-1000, or everything else. */
export type RankBand = "top500" | "top1000" | "rest";
/** AMQ guess rate: 50+, 30-50 (plus unrated songs), under 30. */
export type GuessColumn = "high" | "mid" | "low";

export interface GridCell {
  band: RankBand;
  column: GuessColumn;
}

export interface RankedAnime {
  aniListId: number;
  malId: number | null;
  /** 1 is the most popular. */
  rank: number;
}

export const TIER_CELLS: Record<EndlessTier, GridCell[]> = {
  veryEasy: [{ band: "top500", column: "high" }],
  easy: [
    { band: "top500", column: "mid" },
    { band: "top1000", column: "high" },
  ],
  medium: [
    { band: "top500", column: "low" },
    { band: "top1000", column: "mid" },
    { band: "rest", column: "high" },
  ],
  hard: [
    { band: "top1000", column: "low" },
    { band: "rest", column: "mid" },
    { band: "rest", column: "low" },
  ],
};

/** The songDifficulty range of a column; ranges stop short of the next one so none overlap. */
export function columnRange(column: GuessColumn): { start: number; end: number; includeUnrated: boolean } {
  if (column === "high") return { start: 50, end: 100, includeUnrated: false };
  if (column === "mid") return { start: 30, end: 49.9, includeUnrated: true };
  return { start: 0, end: 29.9, includeUnrated: false };
}

/** AniList id to rank, for band lookups. */
export function rankIndex(ranking: RankedAnime[]): Map<number, number> {
  return new Map(ranking.map((anime) => [anime.aniListId, anime.rank]));
}

export function rankBand(aniListId: number | null, ranks: ReadonlyMap<number, number>): RankBand {
  const rank = aniListId === null ? undefined : ranks.get(aniListId);
  if (rank === undefined) return "rest";
  if (rank <= 500) return "top500";
  return rank <= 1000 ? "top1000" : "rest";
}

/** MAL ids of a ranked band; shows AniList has no MAL id for cannot be asked about. */
export function bandMalIds(ranking: RankedAnime[], band: Exclude<RankBand, "rest">): number[] {
  const [low, high] = band === "top500" ? [1, 500] : [501, 1000];
  return ranking
    .filter((anime) => anime.rank >= low && anime.rank <= high && anime.malId !== null)
    .map((anime) => anime.malId!);
}

export interface PoolSong {
  annSongId: number;
  aniListId: number | null;
  artistName?: string;
  animeRomaji?: string;
}

export interface GroupedSong extends PoolSong {
  themeType: ThemeType | null;
  /** Left out for Random. */
  tier?: EndlessTier;
  /** Songs of one group are drawn as often as another's, whatever their sizes. */
  group?: string;
}

export interface DrawOptions extends Omit<SpacingOptions, "onePerShow"> {
  /** AMQ song ids not to give again. */
  queued: ReadonlySet<number>;
  /** Which series a show belongs to; each show is its own when left out. */
  seriesOf?: (aniListId: number, title?: string) => string | number;
}

/** A series' number can change once another of its shows turns up, so what was heard earlier is looked up again. */
export const currentSeries = (series: string | number, seriesOf: NonNullable<DrawOptions["seriesOf"]>) =>
  typeof series === "number" ? seriesOf(series) : series;

/** Up to `count` songs of a catalog pool, one per show, spaced out by what was heard. A song with no AniList id is a show of its own. */
export function drawMixed<T extends GroupedSong>(pool: readonly T[], { queued, seriesOf = (id) => id, heard, ...options }: DrawOptions): T[] {
  const open = pool.filter((song) => !queued.has(song.annSongId));
  for (const { aniListId, animeRomaji } of open) if (aniListId !== null) seriesOf(aniListId, animeRomaji);
  const songs = open.map((song) => ({
    song,
    show: song.aniListId ?? `song:${song.annSongId}`,
    series: song.aniListId === null ? `song:${song.annSongId}` : seriesOf(song.aniListId, song.animeRomaji),
    artist: artistKey(song.artistName ?? ""),
    tier: song.tier ?? null,
    themeType: song.themeType,
    group: song.group,
  }));
  const before = heard.map((song) => ({ ...song, series: currentSeries(song.series, seriesOf) }));
  return pickSpaced(songs, { hardApart: Boolean(options.tiers), ...options, heard: before, onePerShow: true }).map(({ song }) => song);
}
