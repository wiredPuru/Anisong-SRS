import type { AnisongRandomSong } from "../lib/anisongdb.ts";
import { toThemeSlot } from "../lib/anisongdb.ts";
import { loadSeries, seriesOfShow } from "./animeSeries.ts";
import { dismissedSongs, ownedSongs, SHORT_SONG_WAIT, SONG_WAIT, type DiscoverRequest, type DiscoverSong, type OwnedSong } from "./discoverRules.ts";
import { artistKey, SERIES_WAIT, type HeardSong } from "./endlessSpacing.ts";
import { catalogSongFilters } from "./partyCatalogFilters.ts";
import { pickCatalogSongs, type TieredSong } from "./partyCatalogPicker.ts";
import { typeOfSlot } from "./themeMix.ts";

export const DISCOVER_BATCH = 5;
const SPACING_TRIES = 3;

export interface DiscoverDeps {
  pick: typeof pickCatalogSongs;
  seriesOf: (aniListId: number, title?: string) => number;
  loadSeries: (aniListIds: number[]) => Promise<void>;
}

const LIVE_DEPS: DiscoverDeps = { pick: pickCatalogSongs, seriesOf: seriesOfShow, loadSeries };

export interface DiscoverInput extends DiscoverRequest {
  /** What was played before, oldest first. */
  plays: readonly DiscoverSong[];
  owned: readonly OwnedSong[];
  /** Songs marked Not interested. */
  dismissed: readonly DiscoverSong[];
  includeInserts: boolean;
}

function toDiscoverSong(song: TieredSong): DiscoverSong | null {
  if (song.aniListId === null) return null;
  return {
    resultKey: `adb:${song.annSongId}`,
    animethemesThemeId: null,
    themeSlot: toThemeSlot(song.songType) ?? `IN-${song.annSongId}`,
    songTitle: song.songTitle,
    songTitleNative: null,
    artistName: song.artistName,
    animeAniListId: song.aniListId,
    animeAnimethemesId: null,
    animeTitleRomaji: song.animeRomaji,
    videoUrl: song.videoUrl,
    audioUrl: song.audioUrl,
    clipBlocked: false,
    annSongId: song.annSongId,
    tier: song.tier ?? null,
  };
}

/**
 * Up to a batch of songs that rest from `resting`. A show's series is only
 * looked up once it is picked, so a pick that turns out to be another season of
 * something waiting is given back with those after it, and the rest are picked
 * again. After a few tries a repeated series beats no song.
 */
async function pickBatch(input: DiscoverInput, resting: readonly DiscoverSong[], deps: DiscoverDeps): Promise<DiscoverSong[]> {
  const { seriesOf } = deps;
  const isOwned = ownedSongs(input.owned);
  const isDismissed = dismissedSongs(input.dismissed);
  const skip = (song: AnisongRandomSong) => {
    if (song.aniListId === null || (!song.videoUrl && !song.audioUrl)) return true;
    const found = { annSongId: song.annSongId, aniListId: song.aniListId, songTitle: song.songTitle, artistName: song.artistName };
    return isOwned(found) || isDismissed(found);
  };
  const { options } = catalogSongFilters(null, input.includeInserts);
  const heardOf = (song: DiscoverSong): HeardSong => ({
    series: seriesOf(song.animeAniListId, song.animeTitleRomaji),
    artist: artistKey(song.artistName ?? ""),
    tier: song.tier,
    themeType: typeOfSlot(song.themeSlot),
  });
  const before = [...input.plays.slice(-SERIES_WAIT), ...input.upcoming];

  const taken: DiscoverSong[] = [];
  let repeat: DiscoverSong | null = null;
  for (let attempt = 0; attempt < SPACING_TRIES && taken.length < DISCOVER_BATCH; attempt++) {
    const { songs } = await deps.pick({
      difficulties: input.difficulties,
      options,
      filters: null,
      seasons: null,
      queued: new Set([...resting, ...input.upcoming, ...taken].map((song) => song.annSongId)),
      skip,
      count: DISCOVER_BATCH - taken.length,
      heard: [...before, ...taken].map(heardOf),
      seriesOf,
    });
    const found = songs.map(toDiscoverSong).filter((song) => song !== null);
    if (!found.length) break;
    const waiting = () => new Set([...before, ...taken].slice(-SERIES_WAIT).map((song) => heardOf(song).series));
    // The picker knew about these and had nothing better.
    const known = waiting();
    const allowed = new Set(found.filter((song) => known.has(heardOf(song).series)));
    await deps.loadSeries(found.map((song) => song.animeAniListId));
    for (const song of found) {
      if (!allowed.has(song) && waiting().has(heardOf(song).series)) {
        repeat ??= song;
        break;
      }
      taken.push(song);
    }
  }
  return taken.length || !repeat ? taken : [repeat];
}

/** The next songs to discover; none only when this mix has nothing left to play. */
export async function pickDiscoverSongs(input: DiscoverInput, deps: DiscoverDeps = LIVE_DEPS): Promise<DiscoverSong[]> {
  const songs = await pickBatch(input, input.plays.slice(-SONG_WAIT), deps);
  if (songs.length || input.plays.length <= SHORT_SONG_WAIT) return songs;
  return pickBatch(input, input.plays.slice(-SHORT_SONG_WAIT), deps);
}
