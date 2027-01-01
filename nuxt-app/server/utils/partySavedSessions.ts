import { desc, eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { partySession } from "../db/schema.ts";
import type { PartyGameState } from "./partyGame.ts";
import { currentSession, songScorers, type PartySessionSong, type PartySongScorer } from "./partySessionLog.ts";

export interface SavedSessionPlayer {
  id: number;
  name: string;
  score: number;
}

export interface SavedSessionData {
  songs: PartySessionSong[];
  players: SavedSessionPlayer[];
}

/** The game being scored, as it is kept: only who took part, with the scores on the board. Null before its first song. */
export function toSavedSession(state: PartyGameState): SavedSessionData | null {
  const { game, songs: all, names } = currentSession(state);
  const earlier = new Set(all.filter((song) => song.game < game).map((song) => song.token));
  // The song on screen during a reset is logged again in the new game, with nothing scored on it.
  const songs = all.filter((song) => song.game === game && !(earlier.has(song.token) && !Object.values(song.points).some(Boolean)));
  if (!songs.length) return null;
  const onBoard = new Map(state.scoreboard.players.map((player) => [player.id, player.score]));
  const players = Object.entries(names).flatMap(([key, name]): SavedSessionPlayer[] => {
    const id = Number(key);
    const earned = songs.reduce((sum, song) => sum + (song.points[id] ?? 0), 0);
    const score = onBoard.get(id) ?? earned;
    return score !== 0 || songs.some((song) => song.present.includes(id)) ? [{ id, name, score }] : [];
  });
  return { songs, players: players.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)) };
}

/** Updates the save with this id, or makes a new one when there is none (any more). */
export function storeSession(id: number | null, data: SavedSessionData): number {
  const updated = id === null ? undefined : db.update(partySession).set({ data }).where(eq(partySession.id, id)).returning({ id: partySession.id }).get();
  return (updated ?? db.insert(partySession).values({ data }).returning({ id: partySession.id }).get()).id;
}

export function sessionExists(id: number): boolean {
  return db.select({ id: partySession.id }).from(partySession).where(eq(partySession.id, id)).get() !== undefined;
}

export interface SavedSessionRow {
  id: number;
  name: string | null;
  playedAt: Date;
  songCount: number;
  /** Best first. */
  players: { name: string; score: number }[];
}

export interface SavedSessionDetail extends SavedSessionRow {
  songs: { number: number; anime: string; song: string; artist: string; slot: string; video: boolean; scorers: PartySongScorer[] }[];
}

/** Each song once, in order: a video's questions are one entry. */
export function playedSongs({ songs }: SavedSessionData): PartySessionSong[] {
  const seen = new Set<string>();
  return songs.filter(({ token }) => {
    const base = token.split("#")[0]!;
    return !seen.has(base) && seen.add(base);
  });
}

type Row = typeof partySession.$inferSelect;
const toRow = ({ id, name, playedAt, data }: Row): SavedSessionRow => ({
  id, name, playedAt, songCount: playedSongs(data).length, players: data.players.map((player) => ({ name: player.name, score: player.score })),
});
const find = (id: number): Row | undefined => db.select().from(partySession).where(eq(partySession.id, id)).get();

export function listSavedSessions(): SavedSessionRow[] {
  return db.select().from(partySession).orderBy(desc(partySession.playedAt), desc(partySession.id)).all().map(toRow);
}

export function savedSessionData(id: number): SavedSessionData | null {
  return find(id)?.data ?? null;
}

export function getSavedSession(id: number): SavedSessionDetail | null {
  const row = find(id);
  if (!row) return null;
  const { songs, players } = row.data;
  const scorers = songScorers({ game: songs[0]?.game ?? 1, songs, names: Object.fromEntries(players.map((player) => [player.id, player.name])) });
  return {
    ...toRow(row),
    songs: playedSongs(row.data).map(({ answer, video, token }, i) => ({
      number: i + 1,
      anime: answer.animeTitleEnglish,
      song: video ? "YouTube video" : answer.songTitle,
      artist: answer.artistName,
      slot: answer.themeSlot,
      video,
      scorers: scorers.get(token.split("#")[0]!) ?? [],
    })),
  };
}

export const SESSION_NAME_MAX = 60;

/** An empty name goes back to showing the date. */
export function renameSavedSession(id: number, raw: unknown): boolean {
  const name = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ").slice(0, SESSION_NAME_MAX) : "";
  return db.update(partySession).set({ name: name || null }).where(eq(partySession.id, id)).returning().get() !== undefined;
}

export function deleteSavedSession(id: number): boolean {
  return db.delete(partySession).where(eq(partySession.id, id)).returning().get() !== undefined;
}
