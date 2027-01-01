import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db/client.ts";
import { partySession, partyStatChange, partyStatName } from "../db/schema.ts";
import { PLAYER_NAME_MAX, type PartyAllTime, type PartyPlayer } from "./partyGame.ts";
import { playedSongs, type SavedSessionData } from "./partySavedSessions.ts";

export type StatField = "sessions" | "points" | "songs" | "plays";
export type StatLabel = { name: string } | { anime: string; song: string; artist: string };

interface StatGame {
  playedAt: Date;
  data: SavedSessionData;
}
interface StatName {
  key: string;
  name: string;
  target: string;
}
interface StatChange {
  kind: "player" | "song";
  key: string;
  field: StatField;
  amount: number;
  label: StatLabel;
}

type PlayerNumbers = Record<"sessions" | "points" | "songs", number>;
export interface StatPlayer extends PlayerNumbers {
  key: string;
  name: string;
  average: number;
  /** What the saved sessions add up to, without what was typed. */
  counted: PlayerNumbers;
  /** Other names counted as this player. */
  also: { key: string; name: string }[];
}
export interface StatSong {
  key: string;
  anime: string;
  song: string;
  artist: string;
  plays: number;
  counted: { plays: number };
  lastPlayed: Date | null;
}

const tidy = (text: string) => text.trim().replace(/\s+/g, " ");
export const statKey = (text: string): string => tidy(text.normalize("NFKC")).toLowerCase();
const songKey = (anime: string, song: string) => `${statKey(anime)}|${statKey(song)}`;
const round = (value: number) => Math.round(value * 100) / 100;

/** Every player, most points first. `sources` holds the names each was found under, for writing a change back. */
export function countPlayers(games: readonly StatGame[], names: readonly StatName[], changes: readonly StatChange[]) {
  const known = new Map(names.map((row) => [row.key, row]));
  const players = new Map<string, StatPlayer>();
  const sources = new Map<string, Map<string, string>>();
  function playerFor(name: string): StatPlayer {
    const shown = known.get(statKey(name))?.target ?? tidy(name);
    const key = statKey(shown);
    let player = players.get(key);
    if (!player) {
      const also = names.filter((row) => row.key !== key && statKey(row.target) === key).map((row) => ({ key: row.key, name: row.name }));
      player = { key, name: known.get(key)?.target ?? shown, sessions: 0, points: 0, songs: 0, average: 0, counted: { sessions: 0, points: 0, songs: 0 }, also };
      players.set(key, player);
      sources.set(key, new Map());
    }
    sources.get(key)!.set(statKey(name), tidy(name));
    return player;
  }

  for (const { data } of games) {
    const byId = new Map(data.players.map((entry) => [entry.id, playerFor(entry.name)]));
    for (const entry of data.players) byId.get(entry.id)!.counted.points += entry.score;
    for (const player of new Set(byId.values())) player.counted.sessions += 1;
    for (const song of playedSongs(data)) {
      for (const player of new Set(song.present.map((id) => byId.get(id)))) if (player) player.counted.songs += 1;
    }
  }
  for (const player of players.values()) Object.assign(player, player.counted);
  for (const { kind, field, amount, label } of changes) {
    if (kind !== "player" || !("name" in label) || field === "plays") continue;
    const player = playerFor(label.name);
    player[field] = round(player[field] + amount);
  }
  for (const player of players.values()) player.average = player.sessions > 0 ? round(player.points / player.sessions) : 0;
  return { players: [...players.values()].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name)), sources };
}

/** Every song, most played first. YouTube videos are left out: nobody wrote down what was in them. */
export function countSongs(games: readonly StatGame[], changes: readonly StatChange[]): StatSong[] {
  const songs = new Map<string, StatSong>();
  function songFor(anime: string, song: string, artist: string): StatSong {
    const key = songKey(anime, song);
    const found = songs.get(key) ?? { key, anime, song, artist, plays: 0, counted: { plays: 0 }, lastPlayed: null };
    songs.set(key, found);
    return found;
  }
  for (const { playedAt, data } of games) {
    for (const { answer, video } of playedSongs(data)) {
      if (video) continue;
      const song = songFor(answer.animeTitleEnglish || answer.animeTitleRomaji, answer.songTitle, answer.artistName);
      song.counted.plays = song.plays += 1;
      if (!song.lastPlayed || playedAt > song.lastPlayed) song.lastPlayed = playedAt;
    }
  }
  for (const { kind, amount, label } of changes) {
    if (kind === "song" && "song" in label) songFor(label.anime, label.song, label.artist).plays += amount;
  }
  return [...songs.values()].sort((a, b) => b.plays - a.plays || a.anime.localeCompare(b.anime));
}

const load = () => ({
  games: db.select({ playedAt: partySession.playedAt, data: partySession.data }).from(partySession).all() as StatGame[],
  names: db.select().from(partyStatName).all() as StatName[],
  changes: db.select().from(partyStatChange).all() as StatChange[],
});

export function partyStats(): { players: StatPlayer[]; songs: StatSong[] } {
  const { games, names, changes } = load();
  return { players: countPlayers(games, names, changes).players, songs: countSongs(games, changes) };
}

type Outcome = "ok" | "missing" | "noSessions";

function clearChange(kind: StatChange["kind"], keys: string[], field: StatField): void {
  db.delete(partyStatChange).where(and(eq(partyStatChange.kind, kind), inArray(partyStatChange.key, keys), eq(partyStatChange.field, field))).run();
}

function addChange(kind: StatChange["kind"], key: string, field: StatField, by: number, label: StatLabel): void {
  const same = and(eq(partyStatChange.kind, kind), eq(partyStatChange.key, key), eq(partyStatChange.field, field));
  const amount = (db.select({ amount: partyStatChange.amount }).from(partyStatChange).where(same).get()?.amount ?? 0) + by;
  db.delete(partyStatChange).where(same).run();
  // A sum of typed decimals can miss zero by a hair.
  if (Math.abs(amount) > 1e-9) db.insert(partyStatChange).values({ kind, key, field, amount, label }).run();
}

/** Types over one number; null goes back to what was counted. */
export function setPlayerStat(key: string, field: "sessions" | "points" | "songs" | "average", value: number | null): Outcome {
  const { games, names, changes } = load();
  const { players, sources } = countPlayers(games, names, changes);
  const player = players.find((row) => row.key === key);
  if (!player) return "missing";
  const found = sources.get(key)!;
  const stored = field === "average" ? "points" : field;
  if (value === null) {
    clearChange("player", [...found.keys()], stored);
    return "ok";
  }
  if (field === "average" && player.sessions <= 0) return "noSessions";
  const wanted = field === "average" ? value * player.sessions : value;
  // Written under a name the player was found under, so taking combined names apart takes this along.
  const [source, name] = found.has(key) ? [key, found.get(key)!] : [...found][0]!;
  addChange("player", source, stored, wanted - player[stored], { name });
  return "ok";
}

export function setSongPlays(key: string, value: number | null): Outcome {
  const { games, changes } = load();
  const song = countSongs(games, changes).find((row) => row.key === key);
  if (!song) return "missing";
  if (value === null) clearChange("song", [key], "plays");
  else addChange("song", key, "plays", value - song.plays, { anime: song.anime, song: song.song, artist: song.artist });
  return "ok";
}

/** Counts a player under another name; one already in use makes the two the same player. */
export function renameStatPlayer(key: string, raw: string): Outcome {
  const { games, names, changes } = load();
  const { players, sources } = countPlayers(games, names, changes);
  const player = players.find((row) => row.key === key);
  const wanted = tidy(raw).slice(0, PLAYER_NAME_MAX);
  if (!player || !wanted) return "missing";
  const wantedKey = statKey(wanted);
  const other = players.find((row) => row.key !== key && (row.key === wantedKey || row.also.some((name) => name.key === wantedKey)));
  const target = other?.name ?? wanted;
  const moving = new Map([...player.also.map((row) => [row.key, row.name] as const), ...sources.get(key)!, [statKey(target), target] as const]);
  db.transaction((tx) => {
    for (const [from, name] of moving) {
      tx.insert(partyStatName).values({ key: from, name, target }).onConflictDoUpdate({ target: partyStatName.key, set: { target } }).run();
    }
  });
  return "ok";
}

/** Takes one combined name out again, as a player of its own. */
export function splitStatName(key: string): Outcome {
  return db.delete(partyStatName).where(eq(partyStatName.key, key)).returning().get() ? "ok" : "missing";
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;
const best = (rows: readonly StatPlayer[], value: (row: StatPlayer) => number) => {
  const most = Math.max(0, ...rows.map(value));
  const names = most > 0 ? rows.filter((row) => value(row) === most).map((row) => row.name) : [];
  return names.length ? { most, names: names.length > 2 ? `${names.slice(0, 2).join(", ")} +${names.length - 2}` : names.join(" & ") } : null;
};

/** What the saved games add to the results. Nothing until somebody has played twice: before that it only repeats tonight. */
export function partyAllTime(present: readonly Pick<PartyPlayer, "id" | "name">[]): PartyAllTime | null {
  const { games, names, changes } = load();
  const { players } = countPlayers(games, names, changes);
  if (!players.some((row) => row.sessions >= 2)) return null;
  const targets = new Map(names.map((row) => [row.key, statKey(row.target)]));
  const byKey = new Map(players.map((row) => [row.key, row]));
  const scores: PartyAllTime["scores"] = {};
  for (const { id, name } of present) {
    const row = byKey.get(targets.get(statKey(name)) ?? statKey(name));
    if (row && row.sessions >= 2) scores[id] = { sessions: row.sessions, points: row.points };
  }
  const stats: PartyAllTime["stats"] = [];
  const leader = best(players, (row) => row.points);
  if (leader) stats.push({ id: "allLeader", title: "All-time leader", winner: leader.names, detail: `${plural(leader.most, "point")} over every game` });
  const regular = best(players, (row) => row.sessions);
  if (regular) stats.push({ id: "allRegular", title: "Most games played", winner: regular.names, detail: plural(regular.most, "game") });
  const song = countSongs(games, changes)[0];
  if (song && song.plays >= 2) stats.push({ id: "allSong", title: "Most played song ever", winner: song.song, detail: `${song.anime}, ${plural(song.plays, "time")}` });
  return { scores, stats };
}
