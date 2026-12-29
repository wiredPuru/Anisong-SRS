import { ENDLESS_TIERS, type DifficultyWeights, type EndlessTier } from "./difficultyMix.ts";
import { THEME_TYPES, type ThemeType } from "./studyFilters.ts";
import type { ThemeMix } from "./themeMix.ts";
import { pickWeighted } from "./weightedPick.ts";

/** Songs that play before a series may come back, counted across parties. */
export const SERIES_WAIT = 100;
export const ARTIST_WAIT = 10;
/** How far back the amounts are evened out. */
const EVEN_WINDOW = 20;

export interface HeardSong {
  series: string | number;
  artist: string | null;
  tier: EndlessTier | null;
  themeType: ThemeType | null;
}

export interface SpacedSong extends HeardSong {
  show: string | number;
  /** Songs of one group are drawn as often as another's, whatever their sizes. */
  group?: string;
}

export function artistKey(name: string): string | null {
  const key = name.trim().toLocaleLowerCase();
  return !key || key === "unknown artist" ? null : key;
}

/** A pick by weight that leans towards whatever has fallen behind its share lately, so the amounts hold over a short stretch too. */
export function pickEven<K extends string>(
  weights: Partial<Record<K, number>>,
  keys: readonly K[],
  available: ReadonlySet<K>,
  recent: readonly (K | null)[],
  random: () => number = Math.random,
): K | null {
  const wanted = keys.filter((key) => (weights[key] ?? 0) > 0);
  const total = wanted.reduce((sum, key) => sum + weights[key]!, 0);
  const window = recent.filter((key): key is K => key !== null && wanted.includes(key)).slice(-EVEN_WINDOW);
  const behind: Partial<Record<K, number>> = {};
  for (const key of wanted) {
    behind[key] = Math.max(0, (weights[key]! / total) * (window.length + 1) - window.filter((entry) => entry === key).length);
  }
  return pickWeighted(behind, keys, available, random) ?? pickWeighted(weights, keys, available, random);
}

export interface SpacingOptions {
  /** Everything played or already queued, oldest first. */
  heard: readonly HeardSong[];
  count: number;
  mix?: ThemeMix | null;
  /** Amounts to even out over the difficulties; null leaves difficulty to chance. */
  tiers?: DifficultyWeights | null;
  /** Never a hard song straight after another while there is anything else. */
  hardApart?: boolean;
  /** The song after the picked one is hard. */
  hardNext?: boolean;
  /** Ends the batch early rather than put two hard songs together. */
  stopAtHard?: boolean;
  onePerShow?: boolean;
  /** Leaves series that are still waiting out, even when nothing else is left. */
  freshOnly?: boolean;
  random?: () => number;
}

function pickOne<T>(items: readonly T[], random: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))]!;
}

/** The songs whose series is not waiting; when all are, those of the series that has waited longest. */
function readySongs<T extends SpacedSong>(songs: T[], heard: readonly HeardSong[], freshOnly: boolean): T[] {
  const lastHeard = new Map(heard.slice(-SERIES_WAIT).map((song, at) => [song.series, at]));
  const fresh = songs.filter((song) => !lastHeard.has(song.series));
  if (fresh.length || freshOnly || !songs.length) return fresh;
  const longest = Math.min(...songs.map((song) => lastHeard.get(song.series)!));
  return songs.filter((song) => lastHeard.get(song.series) === longest);
}

/**
 * The next songs of an endless queue, one at a time: a difficulty and a theme
 * type by how far each is behind its amount, then a show, then one of its
 * songs, so a show with many songs comes up no more than one with a single
 * song. Spacing gives way, longest wait first, before the music stops.
 */
export function pickSpaced<T extends SpacedSong>(pool: readonly T[], options: SpacingOptions): T[] {
  const { mix, tiers, count } = options;
  const random = options.random ?? Math.random;
  const heard = [...options.heard];
  const picked: T[] = [];
  let left = pool.filter((song) => (!mix || (song.themeType !== null && mix[song.themeType] > 0)) && (!tiers || (song.tier !== null && (tiers[song.tier] ?? 0) > 0)));

  while (picked.length < count && left.length) {
    let songs = left;
    if (options.hardApart && (options.hardNext || heard.at(-1)?.tier === "hard")) {
      const others = songs.filter((song) => song.tier !== "hard");
      if (others.length) songs = others;
      else if (options.stopAtHard && picked.length) break;
    }
    if (tiers) {
      const tier = pickEven(tiers, ENDLESS_TIERS, new Set(songs.map((song) => song.tier!)), heard.map((song) => song.tier), random);
      songs = songs.filter((song) => song.tier === tier);
    }
    songs = readySongs(songs, heard, options.freshOnly === true);
    if (!songs.length) break;
    if (mix) {
      const type = pickEven(mix, THEME_TYPES, new Set(songs.map((song) => song.themeType!)), heard.map((song) => song.themeType), random);
      songs = songs.filter((song) => song.themeType === type);
    }
    const artists = new Set(heard.slice(-ARTIST_WAIT).map((song) => song.artist));
    const otherArtists = songs.filter((song) => song.artist === null || !artists.has(song.artist));
    if (otherArtists.length) songs = otherArtists;
    const group = pickOne([...new Set(songs.map((song) => song.group))], random);
    songs = songs.filter((song) => song.group === group);
    const show = pickOne([...new Set(songs.map((song) => song.show))], random);
    const next = pickOne(songs.filter((song) => song.show === show), random);
    picked.push(next);
    heard.push(next);
    left = left.filter((song) => (options.onePerShow ? song.show !== next.show : song !== next));
  }
  return picked;
}
