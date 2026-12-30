import { desc, eq, notInArray } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, card, discoverDismissed, discoverPlay, song } from "../db/schema.ts";
import { ownedSongs, SONG_WAIT, type DiscoverSong, type OwnedSong } from "./discoverRules.ts";

/** What Discover played, oldest first. */
export function listDiscoverPlays(): DiscoverSong[] {
  return db.select({ song: discoverPlay.song }).from(discoverPlay).orderBy(desc(discoverPlay.id)).limit(SONG_WAIT).all().map((row) => row.song).reverse();
}

/** Saves a song as the last one played; hearing it again only moves it. */
export function storeDiscoverPlay(played: DiscoverSong): void {
  db.transaction((tx) => {
    tx.delete(discoverPlay).where(eq(discoverPlay.annSongId, played.annSongId)).run();
    tx.insert(discoverPlay).values({ annSongId: played.annSongId, song: played }).run();
    const kept = tx.select({ id: discoverPlay.id }).from(discoverPlay).orderBy(desc(discoverPlay.id)).limit(SONG_WAIT);
    tx.delete(discoverPlay).where(notInArray(discoverPlay.id, kept)).run();
  });
}

/** Songs marked Not interested, oldest first. */
export function listDismissed(): DiscoverSong[] {
  return db.select({ song: discoverDismissed.song }).from(discoverDismissed).orderBy(discoverDismissed.id).all().map((row) => row.song);
}

export function setDismissed(unwanted: DiscoverSong, dismissed: boolean): void {
  if (dismissed) {
    db.insert(discoverDismissed).values({ annSongId: unwanted.annSongId, song: unwanted }).onConflictDoNothing().run();
  } else {
    db.delete(discoverDismissed).where(eq(discoverDismissed.annSongId, unwanted.annSongId)).run();
  }
}

export interface DiscoverHistorySong {
  song: DiscoverSong;
  inLibrary: boolean;
  dismissed: boolean;
}

/** Everything to look back on, newest first. */
export function discoverHistory(): { played: DiscoverHistorySong[]; dismissed: DiscoverHistorySong[] } {
  const isOwned = ownedSongs(listOwnedSongs());
  const dismissed = listDismissed();
  const ids = new Set(dismissed.map((unwanted) => unwanted.annSongId));
  const rows = (songs: DiscoverSong[]) => songs.reverse().map((entry) => ({
    song: entry,
    inLibrary: isOwned({ ...entry, aniListId: entry.animeAniListId }),
    dismissed: ids.has(entry.annSongId),
  }));
  return { played: rows(listDiscoverPlays()), dismissed: rows(dismissed) };
}

/** Every song with a card, suspended and known ones included. */
export function listOwnedSongs(): OwnedSong[] {
  return db
    .select({ aniListId: anime.aniListId, title: song.title, titleNative: song.titleNative, artistName: artist.name, themeSlot: song.themeSlot })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(anime, eq(song.animeId, anime.id))
    .innerJoin(artist, eq(song.artistId, artist.id))
    .all();
}
