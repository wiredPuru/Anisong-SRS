import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, song } from "../db/schema.ts";
import { fetchAnimeFamily } from "../lib/anilist.ts";
import { fetchSongsByMalIds, toThemeSlot } from "../lib/anisongdb.ts";
import { fetchSeriesThemesByAniListIds } from "../lib/animethemes.ts";
import { getOfflineMode } from "./mediaLibrary.ts";
import { addMissingShows, missingFamily, type SeriesShow } from "./partyThemeHistory.ts";

export interface SeriesLookup {
  shows: SeriesShow[];
  /** The titles of each related show. */
  names: string[][];
  complete: boolean;
}

/** How many related shows to look a series up through when AnimeThemes lacks the show itself. */
const RELATED_LOOKUPS = 3;

function libraryShow(aniListId: number): SeriesShow[] {
  const rows = db
    .select({ title: anime.titleRomaji, year: anime.year, slot: song.themeSlot, song: song.title, native: song.titleNative, artist: artist.name })
    .from(song)
    .innerJoin(anime, eq(anime.id, song.animeId))
    .innerJoin(artist, eq(artist.id, song.artistId))
    .where(eq(anime.aniListId, aniListId))
    .all();
  const first = rows[0];
  if (!first) return [];
  return [{
    aniListIds: [aniListId],
    title: first.title,
    year: first.year,
    themes: rows.map((row) => ({ slot: row.slot, titles: [row.song, row.native].filter((title) => title !== null), artist: row.artist, versions: [] })),
  }];
}

/**
 * The show's whole series. AnimeThemes groups most franchises but lacks many
 * OVAs and films, so AniList names the related shows and AnisongDB lists the
 * themes of any AnimeThemes does not have. What one provider cannot answer the
 * others still do; `complete` is false so the caller can try again.
 */
export async function loadSeriesShows(aniListId: number): Promise<SeriesLookup> {
  if (getOfflineMode()) return { shows: libraryShow(aniListId), names: [], complete: false };
  let complete = true;
  const orElse = <T>(request: Promise<T>, fallback: T) =>
    request.catch(() => {
      complete = false;
      return fallback;
    });

  const [own, family] = await Promise.all([
    orElse(fetchSeriesThemesByAniListIds([aniListId]), []),
    orElse(fetchAnimeFamily(aniListId), []),
  ]);
  let shows = own;
  const related = family.filter((member) => member.aniListId !== aniListId).slice(0, RELATED_LOOKUPS);
  if (!own.length && related.length) {
    shows = await orElse(fetchSeriesThemesByAniListIds(related.map((member) => member.aniListId)), []);
  }

  const missing = missingFamily(shows, family);
  const malIds = missing.flatMap((member) => member.malId ?? []);
  if (malIds.length) {
    const songs = await orElse(fetchSongsByMalIds(malIds), []);
    shows = addMissingShows(shows, missing, songs.map((entry) => ({
      aniListId: entry.aniListId,
      slot: toThemeSlot(entry.songType),
      title: entry.songTitle,
      artist: entry.artistName,
    })));
  }
  if (!shows.some((show) => show.aniListIds.includes(aniListId) && show.themes.length)) shows = [...shows, ...libraryShow(aniListId)];
  return { shows, names: family.map((member) => member.names), complete };
}
