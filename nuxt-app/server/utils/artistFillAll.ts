import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, card, song } from "../db/schema.ts";
import { fetchMalIdsByAniListIds } from "../lib/anilist.ts";
import { fetchSongsByMalIds, toThemeSlot } from "../lib/anisongdb.ts";
import { matchArtists, UNKNOWN_ARTIST } from "./artistFill.ts";
import { getOrCreateArtist } from "./lookup.ts";
import { insertSlot } from "./themeSlot.ts";

const listMissing = () =>
  db
    .select({ cardId: card.id, songId: song.id, songTitle: song.title, themeSlot: song.themeSlot, aniListId: anime.aniListId })
    .from(card)
    .innerJoin(song, eq(song.id, card.songId))
    .innerJoin(artist, eq(artist.id, song.artistId))
    .innerJoin(anime, eq(anime.id, song.animeId))
    .where(eq(artist.name, UNKNOWN_ARTIST))
    .all();

export const countMissingArtists = (): number => listMissing().length;

export interface FilledArtist {
  cardId: number;
  songTitle: string;
  themeSlot: string;
  artistName: string;
}

const SHOWS_PER_REQUEST = 100;

/** Saves the artist of every card AnisongDB lists under the same title. The rest are left for the host. */
export async function fillAllArtists(): Promise<{ filled: FilledArtist[]; left: number }> {
  const missing = listMissing();
  const malIds = [...new Set((await fetchMalIdsByAniListIds([...new Set(missing.map((row) => row.aniListId))])).values())];
  const themes = new Map<number, { themeSlot: string; songTitle: string; artistName: string }[]>();
  for (let start = 0; start < malIds.length; start += SHOWS_PER_REQUEST) {
    for (const found of await fetchSongsByMalIds(malIds.slice(start, start + SHOWS_PER_REQUEST))) {
      if (found.aniListId === null) continue;
      const themeSlot = toThemeSlot(found.songType) ?? insertSlot(found.annSongId);
      themes.set(found.aniListId, [...(themes.get(found.aniListId) ?? []), { themeSlot, songTitle: found.songTitle, artistName: found.artistName }]);
    }
  }

  const matched = matchArtists(missing, themes);
  const unknown = db.select({ id: artist.id }).from(artist).where(eq(artist.name, UNKNOWN_ARTIST)).all().map((row) => row.id);
  const filled = db.transaction(() =>
    matched.filter(({ song: row, artist: name }) =>
      // Still unknown: the host may have typed one in while this ran.
      db.update(song).set({ artistId: getOrCreateArtist(name).id }).where(and(eq(song.id, row.songId), inArray(song.artistId, unknown))).run().changes > 0,
    ),
  );
  return {
    filled: filled.map(({ song: row, artist: artistName }) => ({ cardId: row.cardId, songTitle: row.songTitle, themeSlot: row.themeSlot, artistName })),
    left: countMissingArtists(),
  };
}
