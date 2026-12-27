import { searchSongs, searchSongsByAnime } from "../../../../lib/anisongdb.ts";
import { listCards } from "../../../../utils/cards.ts";
import { getIncludeInsertSongs, getOfflineMode } from "../../../../utils/mediaLibrary.ts";
import { rememberSetSongs } from "../../../../utils/partySetLists.ts";

const MIN_QUERY_LENGTH = 2;
const LIBRARY_ROWS = 15;

/** Songs for a set list by anime, song or artist: the library's first, then AnisongDB's by song and by show. */
export default defineEventHandler(async (event) => {
  const raw = getQuery(event).q;
  const q = typeof raw === "string" ? raw.trim() : "";
  if (q.length < MIN_QUERY_LENGTH) return { library: [], catalog: [], catalogFailed: false };
  const cards = listCards(1, q).items;
  const library = cards.slice(0, LIBRARY_ROWS).map((card) => ({
    cardId: card.id,
    animeTitle: card.animeTitleEnglish,
    songTitle: card.songTitle,
    artistName: card.artistName,
    themeSlot: card.themeSlot,
  }));
  if (getOfflineMode()) return { library, catalog: [], catalogFailed: true };
  const options = { includeInserts: getIncludeInsertSongs() };
  const found = await Promise.allSettled([searchSongsByAnime(q, options), searchSongs(q, options)]);
  const songs = [...new Map(found.flatMap((part) => (part.status === "fulfilled" ? part.value : [])).map((song) => [song.annSongId, song])).values()];
  rememberSetSongs(songs);
  const owned = new Set(cards.map((card) => `${card.animeAniListId} ${card.themeSlot}`));
  return {
    library,
    catalog: songs
      .filter((song) => (song.videoUrl || song.audioUrl) && !owned.has(`${song.animeAniListId} ${song.themeSlot}`))
      .map((song) => ({ annSongId: song.annSongId, animeTitle: song.animeTitleRomaji, songTitle: song.songTitle, artistName: song.artistName ?? "Unknown artist", themeSlot: song.themeSlot })),
    catalogFailed: found.every((part) => part.status === "rejected"),
  };
});
