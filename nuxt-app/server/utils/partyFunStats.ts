import { playerStats, type PlayerScore } from "./partyPlayerStats.ts";
import type { PartySession, PartySessionSong } from "./partySessionLog.ts";

export interface PartyFunStat {
  id: string;
  title: string;
  /** Who or what won it. */
  winner: string;
  detail: string;
}

const NAMES_SHOWN = 2;

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/** The highest count and everything tied for it; null below `least`. */
function top<K>(counts: Map<K, number>, least: number): { count: number; keys: K[] } | null {
  const count = Math.max(0, ...counts.values());
  if (count < least) return null;
  return { count, keys: [...counts].filter(([, value]) => value === count).map(([key]) => key) };
}

function tally<K>(keys: Iterable<K>): Map<K, number> {
  const counts = new Map<K, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
}

const scorersOf = (song: PartySessionSong): number[] => Object.entries(song.points).filter(([, points]) => points > 0).map(([id]) => Number(id));

/** Each player's longest run of songs in a row that gave them points. */
export function longestStreaks(songs: readonly PartySessionSong[]): Map<number, number> {
  const best = new Map<number, number>();
  let running = new Map<number, number>();
  for (const song of songs) {
    running = new Map(scorersOf(song).map((id) => [id, (running.get(id) ?? 0) + 1]));
    for (const [id, run] of running) best.set(id, Math.max(best.get(id) ?? 0, run));
  }
  return best;
}

/**
 * Each player's longest run of songs in a row that gave them nothing, between
 * the first and last song they were seen on: a phone that locks for a while is
 * still playing, and one that left is not in a drought.
 */
export function longestDroughts(songs: readonly PartySessionSong[]): Map<number, number> {
  const best = new Map<number, number>();
  const running = new Map<number, number>();
  for (const song of songs) {
    const scorers = scorersOf(song);
    const seen = new Set([...song.present, ...scorers]);
    for (const id of seen) if (!running.has(id)) running.set(id, 0);
    for (const [id, run] of running) running.set(id, scorers.includes(id) ? 0 : run + 1);
    for (const id of seen) best.set(id, Math.max(best.get(id) ?? 0, running.get(id)!));
  }
  return best;
}

function listed(names: string[]): string {
  if (names.length > NAMES_SHOWN) return `${names.slice(0, NAMES_SHOWN).join(", ")} +${names.length - NAMES_SHOWN}`;
  return names.join(" & ");
}

/** Fun facts about the game being scored. Only songs already revealed count, so nothing is given away. */
export function funStats(session: PartySession, shown: { anime: boolean; artist: boolean; song: boolean }, standings: readonly PlayerScore[] = []): PartyFunStat[] {
  const songs = session.songs.filter((song) => song.game === session.game && song.revealed);
  const known = songs.filter((song) => !song.video);
  const who = (ids: number[]) => listed(ids.map((id) => session.names[id] ?? "Player"));
  const stats: PartyFunStat[] = [];

  const streak = top(longestStreaks(songs), 2);
  if (streak) stats.push({ id: "streak", title: "Longest streak", winner: who(streak.keys), detail: `Scored ${streak.count} songs in a row` });

  const voices = top(tally(songs.flatMap((song) => Object.entries(song.marks).filter(([, marks]) => marks.artist !== undefined).map(([id]) => Number(id)))), 1);
  if (voices) stats.push({ id: "voice", title: "Voice detective", winner: who(voices.keys), detail: `${plural(voices.count, "artist")} right` });

  const artists = shown.artist ? top(tally(known.map((song) => song.answer.artistName).filter((name) => name && name.toLowerCase() !== "unknown artist")), 2) : null;
  if (artists) stats.push({ id: "artist", title: "Most played artist", winner: listed(artists.keys), detail: plural(artists.count, "song") });

  const shows = shown.anime ? top(tally(known.map((song) => song.answer.animeTitleEnglish || song.answer.animeTitleRomaji).filter(Boolean)), 2) : null;
  if (shows) stats.push({ id: "anime", title: "Most played anime", winner: listed(shows.keys), detail: plural(shows.count, "song") });

  // Without a single point, a drought only says nobody was keeping score.
  const drought = songs.some((song) => scorersOf(song).length) ? top(longestDroughts(songs), 2) : null;
  if (drought) stats.push({ id: "drought", title: "Longest drought", winner: who(drought.keys), detail: `${drought.count} songs in a row without a point` });

  return [...stats, ...playerStats(songs, standings, who, shown.song)];
}
