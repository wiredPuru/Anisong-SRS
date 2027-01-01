import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { partySession } from "../db/schema.ts";
import type { PartyGameState } from "./partyGame.ts";
import { currentSession, type PartySessionSong } from "./partySessionLog.ts";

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
