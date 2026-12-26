import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, song } from "../db/schema.ts";
import { fetchSeriesThemesByAniListId } from "../lib/animethemes.ts";
import { getOfflineMode } from "./mediaLibrary.ts";
import type { SeriesShow } from "./partyThemeHistory.ts";

function libraryShow(aniListId: number): SeriesShow[] {
  const rows = db
    .select({ title: anime.titleEnglish, year: anime.year, slot: song.themeSlot, song: song.title, native: song.titleNative, artist: artist.name })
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

/** The show's whole series from AnimeThemes, or what the library knows when that is offline, down or empty. */
export async function loadSeriesShows(aniListId: number): Promise<{ shows: SeriesShow[]; complete: boolean }> {
  if (!getOfflineMode()) {
    try {
      const shows = await fetchSeriesThemesByAniListId(aniListId);
      return { shows: shows.length ? shows : libraryShow(aniListId), complete: true };
    } catch {
      // The reveal and the host panel do without the full list.
    }
  }
  return { shows: libraryShow(aniListId), complete: false };
}
