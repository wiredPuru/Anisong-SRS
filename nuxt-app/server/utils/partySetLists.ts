import { asc, count, eq, max, sql } from "drizzle-orm";
import { db } from "../db/client.ts";
import { partySetList, partySetSong } from "../db/schema.ts";
import type { AnisongSongResult } from "../lib/anisongdb.ts";
import { getCardsByIds } from "./cards.ts";

/** What a song needs to be played and named without a library card. */
export interface PartySetSongData {
  /** Null for a song that came from a library card. */
  annSongId: number | null;
  themeSlot: string;
  songTitle: string;
  artistName: string;
  animeEnglish: string;
  animeRomaji: string;
  videoUrl: string | null;
  audioUrl: string | null;
  aniListId: number | null;
}

export interface SetListEntry {
  id: number;
  cardId: number | null;
  song: PartySetSongData;
}

export interface SetListSummary {
  id: number;
  name: string;
  songCount: number;
}

export interface SetListDetail {
  id: number;
  name: string;
  songs: { id: number; animeTitle: string; songTitle: string; artistName: string; themeSlot: string; inLibrary: boolean }[];
}

export type SetListError = { error: string; status: number };

export const SET_LIST_MAX = 500;
const NAME_MAX = 60;
const GONE: SetListError = { error: "That set list no longer exists.", status: 404 };

// A song whose card was deleted has no AMQ id to be told apart by, so it takes
// one built from its row, above AMQ's and AnimeThemes' ids and below the videos'.
const ROW_ID_BASE = 5_000_000_000;
export const setSongCatalogId = (entry: SetListEntry): number => entry.song.annSongId ?? ROW_ID_BASE + entry.id;

function parseName(value: unknown): { name: string } | SetListError {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!name) return { error: "Give the set list a name.", status: 400 };
  return name.length > NAME_MAX ? { error: `Keep the name to ${NAME_MAX} characters.`, status: 400 } : { name };
}

function nameTaken(name: string, exceptId = 0): boolean {
  const row = db.select({ id: partySetList.id }).from(partySetList).where(sql`lower(${partySetList.name}) = lower(${name})`).get();
  return row !== undefined && row.id !== exceptId;
}

export function listSetLists(): SetListSummary[] {
  return db
    .select({ id: partySetList.id, name: partySetList.name, songCount: count(partySetSong.id) })
    .from(partySetList)
    .leftJoin(partySetSong, eq(partySetSong.setListId, partySetList.id))
    .groupBy(partySetList.id)
    .orderBy(sql`lower(${partySetList.name})`)
    .all();
}

export function setListEntries(id: number): SetListEntry[] {
  return db
    .select({ id: partySetSong.id, cardId: partySetSong.cardId, song: partySetSong.song })
    .from(partySetSong)
    .where(eq(partySetSong.setListId, id))
    .orderBy(asc(partySetSong.position), asc(partySetSong.id))
    .all();
}

export function getSetList(id: number): SetListDetail | null {
  const row = db.select({ id: partySetList.id, name: partySetList.name }).from(partySetList).where(eq(partySetList.id, id)).get();
  if (!row) return null;
  const songs = setListEntries(id);
  // A card edited since then shows what it says now.
  const cards = new Map(getCardsByIds(songs.flatMap((song) => song.cardId ?? [])).map((card) => [card.id, card]));
  return {
    ...row,
    songs: songs.map(({ id: songId, cardId, song }) => {
      const card = cardId === null ? undefined : cards.get(cardId);
      return {
        id: songId,
        animeTitle: card?.animeTitleEnglish ?? song.animeEnglish,
        songTitle: card?.songTitle ?? song.songTitle,
        artistName: card?.artistName ?? song.artistName,
        themeSlot: card?.themeSlot ?? song.themeSlot,
        inLibrary: card !== undefined,
      };
    }),
  };
}

const NAME_TAKEN: SetListError = { error: "You already have a set list with that name.", status: 409 };

export function createSetList(rawName: unknown): { id: number } | SetListError {
  const parsed = parseName(rawName);
  if ("error" in parsed) return parsed;
  if (nameTaken(parsed.name)) return NAME_TAKEN;
  return db.insert(partySetList).values(parsed).returning({ id: partySetList.id }).get();
}

export function renameSetList(id: number, rawName: unknown): { id: number } | SetListError {
  const parsed = parseName(rawName);
  if ("error" in parsed) return parsed;
  if (nameTaken(parsed.name, id)) return NAME_TAKEN;
  return db.update(partySetList).set(parsed).where(eq(partySetList.id, id)).returning({ id: partySetList.id }).get() ?? GONE;
}

export function deleteSetList(id: number): boolean {
  return db.delete(partySetList).where(eq(partySetList.id, id)).run().changes > 0;
}

// Search results are remembered here, so adding one trusts nothing the browser sends.
const REMEMBER_MAX = 1000;
const seen = new Map<number, PartySetSongData>();

export function rememberSetSongs(results: AnisongSongResult[]): void {
  for (const result of results) {
    seen.delete(result.annSongId);
    seen.set(result.annSongId, {
      annSongId: result.annSongId,
      themeSlot: result.themeSlot,
      songTitle: result.songTitle,
      artistName: result.artistName ?? "Unknown artist",
      animeEnglish: result.animeTitleRomaji,
      animeRomaji: result.animeTitleRomaji,
      videoUrl: result.videoUrl,
      audioUrl: result.audioUrl,
      aniListId: result.animeAniListId,
    });
  }
  for (const id of seen.keys()) {
    if (seen.size <= REMEMBER_MAX) break;
    seen.delete(id);
  }
}

function pickedSong(pick: { cardId?: unknown; annSongId?: unknown }): Omit<SetListEntry, "id"> | SetListError {
  if (typeof pick.annSongId === "number") {
    const song = seen.get(pick.annSongId);
    return song ? { cardId: null, song } : { error: "Search for that song again, then add it.", status: 404 };
  }
  const card = typeof pick.cardId === "number" ? getCardsByIds([pick.cardId])[0] : undefined;
  if (!card) return { error: "That song is no longer in your library.", status: 404 };
  return {
    cardId: card.id,
    song: {
      annSongId: null,
      themeSlot: card.themeSlot,
      songTitle: card.songTitle,
      artistName: card.artistName,
      animeEnglish: card.animeTitleEnglish,
      animeRomaji: card.animeTitleRomaji,
      videoUrl: card.animethemesVideoUrl,
      audioUrl: card.animethemesAudioUrl,
      aniListId: card.animeAniListId,
    },
  };
}

// The queue holds a song once, so a list does too, whichever way it was found.
const songKey = ({ song }: Omit<SetListEntry, "id">) => `${song.aniListId} ${song.themeSlot} ${song.songTitle.toLowerCase()}`;

export function addSetSong(setListId: number, pick: { cardId?: unknown; annSongId?: unknown }): { id: number } | SetListError {
  const added = pickedSong(pick);
  if ("error" in added) return added;
  return db.transaction((tx) => {
    if (!tx.select({ id: partySetList.id }).from(partySetList).where(eq(partySetList.id, setListId)).get()) return GONE;
    const songs = setListEntries(setListId);
    if (songs.length >= SET_LIST_MAX) return { error: `A set list holds up to ${SET_LIST_MAX} songs.`, status: 409 };
    if (songs.some((song) => (added.cardId !== null && song.cardId === added.cardId) || songKey(song) === songKey(added))) {
      return { error: "That song is already in this set list.", status: 409 };
    }
    const last = tx.select({ at: max(partySetSong.position) }).from(partySetSong).where(eq(partySetSong.setListId, setListId)).get()?.at ?? -1;
    return tx.insert(partySetSong).values({ setListId, position: last + 1, ...added }).returning({ id: partySetSong.id }).get();
  });
}

export function removeSetSong(setListId: number, songId: number): boolean {
  if (!setListEntries(setListId).some((song) => song.id === songId)) return false;
  return db.delete(partySetSong).where(eq(partySetSong.id, songId)).run().changes > 0;
}

/** Saves a new order, which must name every song in the list once. */
export function orderSetSongs(setListId: number, order: unknown): { ok: true } | SetListError {
  const ids = setListEntries(setListId).map((song) => song.id);
  if (!Array.isArray(order) || order.length !== ids.length || new Set(order).size !== ids.length || !ids.every((id) => order.includes(id))) {
    return { error: "The list changed somewhere else. Close it and open it again.", status: 409 };
  }
  db.transaction((tx) => {
    order.forEach((id: number, position) => tx.update(partySetSong).set({ position }).where(eq(partySetSong.id, id)).run());
  });
  return { ok: true };
}
