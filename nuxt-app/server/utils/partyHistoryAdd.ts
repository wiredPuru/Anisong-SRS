import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, card, song } from "../db/schema.ts";
import { fetchAnimeFromAniList } from "../lib/anilist.ts";
import { fetchThemeVersionsByAniListId } from "../lib/animethemes.ts";
import { fetchSongsByMalIds, toThemeSlot } from "../lib/anisongdb.ts";
import { assertOnline } from "./networkMode.ts";
import type { CatalogSong } from "./partyStore.ts";
import { matchHistoryPick, type HistoryPick } from "./partyThemeHistory.ts";

// Catalog songs are told apart by AMQ song id. An AnimeThemes clip has none, so
// its theme id and version take a range far above AMQ's.
const ANIMETHEMES_ID_BASE = 1_000_000_000;
const animethemesSongId = (themeId: number, version: number) => ANIMETHEMES_ID_BASE + themeId * 100 + version;

export type HistorySong = { cardId: number } | { catalog: CatalogSong; fixedClip: boolean };

export function libraryCard(pick: HistoryPick): number | null {
  const rows = db
    .select({ cardId: card.id, slot: song.themeSlot, title: song.title, native: song.titleNative })
    .from(card)
    .innerJoin(song, eq(song.id, card.songId))
    .innerJoin(anime, eq(anime.id, song.animeId))
    .where(eq(anime.aniListId, pick.aniListId))
    .all();
  return matchHistoryPick(rows, pick, (row) => ({ slot: row.slot, titles: [row.title, row.native] }))?.cardId ?? null;
}

export async function fromAnisongDb(pick: HistoryPick): Promise<HistorySong | null> {
  const show = await fetchAnimeFromAniList(pick.aniListId);
  if (!show?.malId) return null;
  const songs = (await fetchSongsByMalIds([show.malId])).filter((entry) => entry.aniListId === null || entry.aniListId === pick.aniListId);
  const found = matchHistoryPick(songs, pick, (entry) => ({ slot: toThemeSlot(entry.songType), titles: [entry.songTitle] }));
  if (!found || !(found.videoUrl || found.audioUrl)) return null;
  return { catalog: { ...found, aniListId: pick.aniListId, themeSlot: pick.slot }, fixedClip: false };
}

export async function fromAnimeThemes(pick: HistoryPick): Promise<HistorySong | null> {
  const show = await fetchThemeVersionsByAniListId(pick.aniListId);
  const themes = (show?.themes ?? []).filter((theme) => (pick.version === null || theme.version === pick.version) && (theme.videoUrl || theme.audioUrl));
  const found = matchHistoryPick(themes, pick, (theme) => ({ slot: theme.themeSlot, titles: theme.titles }));
  if (!show || !found) return null;
  const romaji = show.titleRomaji ?? show.titleEnglish ?? "Unknown anime";
  return {
    catalog: {
      annSongId: animethemesSongId(found.animethemesThemeId, found.version),
      themeSlot: pick.slot,
      songTitle: pick.song,
      artistName: found.artistName ?? "Unknown artist",
      animeEnglish: show.titleEnglish ?? romaji,
      animeRomaji: romaji,
      videoUrl: found.videoUrl,
      audioUrl: found.audioUrl,
      aniListId: pick.aniListId,
    },
    fixedClip: true,
  };
}

/**
 * Something playable for a row of the opening and ending history: the host's
 * own card first, then AnisongDB, then AnimeThemes. A named version comes
 * straight from AnimeThemes, the only provider that keeps versions apart.
 */
export async function resolveHistoryPick(pick: HistoryPick): Promise<HistorySong | null> {
  if (pick.version !== null) {
    assertOnline();
    return fromAnimeThemes(pick);
  }
  const cardId = libraryCard(pick);
  if (cardId !== null) return { cardId };
  assertOnline();
  // One provider being down should not stop the other from answering.
  return (await fromAnisongDb(pick).catch(() => null)) ?? (await fromAnimeThemes(pick));
}
