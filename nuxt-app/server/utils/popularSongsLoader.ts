import { fetchPlaylistThemes, type PlaylistTheme } from "../lib/animethemesPlaylists.ts";
import { MIN_PLAYLISTS, popularSongs, type PopularLevel, type PopularSongs } from "./songPopularity.ts";

const RETRY_MS = 60 * 1000;

/** Loads each level once; a failure is remembered for a minute as null. */
export function createPopularSongsLoader(fetchThemes: (min: number) => Promise<PlaylistTheme[]> = fetchPlaylistThemes, now: () => number = Date.now) {
  const loaded = new Map<PopularLevel, { songs: PopularSongs | null; at: number }>();
  const loading = new Map<PopularLevel, Promise<PopularSongs | null>>();

  /** The songs, null when they could not be looked up, or undefined when that has yet to be tried. */
  function current(level: PopularLevel): PopularSongs | null | undefined {
    const entry = loaded.get(level);
    return entry && (entry.songs || now() - entry.at < RETRY_MS) ? entry.songs : undefined;
  }

  function load(level: PopularLevel): Promise<PopularSongs | null> {
    const known = current(level);
    if (known !== undefined) return Promise.resolve(known);
    const running = loading.get(level);
    if (running) return running;
    const started = fetchThemes(MIN_PLAYLISTS[level])
      .then(popularSongs, () => null)
      .then((songs) => {
        loaded.set(level, { songs, at: now() });
        loading.delete(level);
        return songs;
      });
    loading.set(level, started);
    return started;
  }

  return { current, load };
}
