import type { PartyFunStat } from "./partyFunStats.ts";
import type { PartySessionSong } from "./partySessionLog.ts";
import { themeSlotType, type ThemeSlotType } from "./themeSlot.ts";

const OLDER_THAN = 2010;
const RECENT_FROM = 2020;
/** Fewer songs than this have no start and finish worth telling apart. */
const THIRDS_LEAST = 9;
const CLIMB_LEAST = 2;
const CLOSE_MOST = 3;
/** More than this tied for something says more about the stat than about them. */
const TIED_MOST = 3;

export interface PlayerScore {
  id: number;
  name: string;
  score: number;
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;
const ordinal = (place: number) => {
  const teens = place % 100 > 10 && place % 100 < 14;
  return `${place}${teens ? "th" : (["th", "st", "nd", "rd"][place % 10] ?? "th")}`;
};
/** Whoever buzzed right on a song; one saved before all of them were kept only has the first. */
const rightOn = (song: PartySessionSong) => song.rightBuzzes ?? (song.buzzWinner === null ? [] : [song.buzzWinner]);
const gains = (song: PartySessionSong) => Object.entries(song.points).flatMap(([id, points]): [number, number][] => (points > 0 ? [[Number(id), points]] : []));

/** Adds up what `of` gives each player over the songs. */
function totals(songs: readonly PartySessionSong[], of: (song: PartySessionSong) => readonly (readonly [number, number])[]): Map<number, number> {
  const sums = new Map<number, number>();
  for (const song of songs) for (const [id, count] of of(song)) sums.set(id, (sums.get(id) ?? 0) + count);
  return sums;
}

function leaders(counts: Map<number, number>, least: number): { count: number; ids: number[] } | null {
  const count = Math.max(0, ...counts.values());
  if (count < least) return null;
  const ids = [...counts].filter(([, value]) => value === count).map(([id]) => id);
  return ids.length > TIED_MOST ? null : { count, ids };
}

const placeOf = (scores: ReadonlyMap<number, number>, id: number) => 1 + [...scores.values()].filter((score) => score > scores.get(id)!).length;

/** The most places anyone climbed from their lowest, once a quarter of the songs had settled the order. */
export function bestComeback(songs: readonly PartySessionSong[], standings: readonly PlayerScore[]): { id: number; from: number; to: number } | null {
  const scores = new Map(standings.map(({ id }) => [id, 0]));
  const lowest = new Map<number, number>();
  const seen = new Set<number>();
  songs.forEach((song, i) => {
    for (const [id, points] of Object.entries(song.points)) if (scores.has(Number(id))) scores.set(Number(id), scores.get(Number(id))! + points);
    for (const id of [...song.present, ...Object.keys(song.points).map(Number)]) seen.add(id);
    if (i + 1 < Math.max(3, songs.length / 4)) return;
    for (const id of scores.keys()) if (seen.has(id)) lowest.set(id, Math.max(lowest.get(id) ?? 1, placeOf(scores, id)));
  });
  const final = new Map(standings.map(({ id, score }) => [id, score]));
  let best: { id: number; from: number; to: number } | null = null;
  for (const [id, from] of lowest) {
    const to = placeOf(final, id);
    // Scores the host typed in are on no song, so the climb would not match the board.
    if (to !== placeOf(scores, id) || from - to < CLIMB_LEAST) continue;
    if (!best || from - to > best.from - best.to) best = { id, from, to };
  }
  return best;
}

function closest(standings: readonly PlayerScore[]): { names: string; gap: number } | null {
  const rows = [...standings].sort((a, b) => b.score - a.score);
  let best: { names: string; gap: number } | null = null;
  for (let i = 1; i < rows.length; i += 1) {
    const gap = rows[i - 1]!.score - rows[i]!.score;
    if (gap > 0 && gap <= CLOSE_MOST && (!best || gap < best.gap)) best = { names: `${rows[i - 1]!.name} & ${rows[i]!.name}`, gap };
  }
  return best;
}

/** What each player stood out for. `songs` are this game's revealed ones, in the order they played. */
export function playerStats(
  songs: readonly PartySessionSong[],
  standings: readonly PlayerScore[],
  who: (ids: number[]) => string,
  showSong: boolean,
): PartyFunStat[] {
  const stats: PartyFunStat[] = [];
  const add = (id: string, title: string, counts: Map<number, number>, least: number, detail: (count: number) => string) => {
    const found = leaders(counts, least);
    if (found) stats.push({ id, title, winner: who(found.ids), detail: detail(found.count) });
  };
  const scored = (song: PartySessionSong) => gains(song).map(([id]) => [id, 1] as const);
  const marked = (...marks: (keyof PartySessionSong["marks"][number])[]) => (song: PartySessionSong) =>
    Object.entries(song.marks).flatMap(([id, held]) => (marks.every((mark) => held[mark] !== undefined) ? [[Number(id), 1] as const] : []));
  const years = (from: number, to: number) => songs.filter((song) => song.answer.facts?.year != null && song.answer.facts.year >= from && song.answer.facts.year < to);
  const ofType = (type: ThemeSlotType) => songs.filter((song) => !song.video && themeSlotType(song.answer.themeSlot) === type);

  const comeback = bestComeback(songs, standings);
  if (comeback) stats.push({ id: "comeback", title: "Best comeback", winner: who([comeback.id]), detail: `From ${ordinal(comeback.from)} to ${ordinal(comeback.to)}` });
  add("onlyOne", "The only one who knew", totals(songs, (song) => (song.present.length > 1 && gains(song).length === 1 ? scored(song) : [])), 2, (count) => `${count} songs nobody else got`);
  add("older", "Time traveler", totals(years(0, OLDER_THAN), scored), 2, (count) => `${count} songs from before ${OLDER_THAN}`);
  add("recent", "Fresh eyes", totals(years(RECENT_FROM, Infinity), scored), 2, (count) => `${count} songs from ${RECENT_FROM} or later`);
  add("endings", "Ending expert", totals(ofType("ED"), gains), 2, (count) => `${count} points on endings`);
  add("inserts", "Insert hunter", totals(ofType("IN"), gains), 1, (count) => `${plural(count, "point")} on insert songs`);
  add("songNames", "Title master", totals(songs, marked("song")), 2, (count) => `${count} song names right`);
  add("perfect", "Perfect answer", totals(songs, marked("anime", "song", "artist")), 1, (count) => `Anime, song and artist on ${plural(count, "song")}`);

  const wrong = totals(songs, (song) => song.wrongBuzzes.map((id) => [id, 1] as const));
  const right = totals(songs, (song) => rightOn(song).map((id) => [id, 1] as const));
  add("wrongBuzzes", "Trigger happy", wrong, 2, (count) => `${count} wrong buzzes`);
  const sharpest = [...right]
    .map(([id, hits]) => ({ id, hits, buzzes: hits + (wrong.get(id) ?? 0) }))
    .filter(({ buzzes }) => buzzes >= 3)
    .sort((a, b) => b.hits / b.buzzes - a.hits / a.buzzes || b.hits - a.hits);
  const sharp = sharpest[0];
  if (sharp && sharp.hits * 2 > sharp.buzzes) {
    const level = sharpest.filter(({ hits, buzzes }) => hits === sharp.hits && buzzes === sharp.buzzes);
    if (level.length <= TIED_MOST) stats.push({ id: "accuracy", title: "Sharpshooter", winner: who(level.map(({ id }) => id)), detail: `${sharp.hits} of ${sharp.buzzes} buzzes right` });
  }

  const third = songs.length < THIRDS_LEAST ? 0 : Math.floor(songs.length / 3);
  if (third) {
    add("start", "Strong start", totals(songs.slice(0, third), gains), 2, (count) => `${count} points in the first ${third} songs`);
    add("finish", "Strong finish", totals(songs.slice(-third), gains), 2, (count) => `${count} points in the last ${third} songs`);
  }

  const single = songs.flatMap((song) => gains(song).map(([id, points]) => ({ id, points, song })));
  const most = Math.max(0, ...single.map(({ points }) => points));
  const biggest = single.filter(({ points }) => points === most);
  const ids = [...new Set(biggest.map(({ id }) => id))];
  if (most >= 3 && ids.length <= TIED_MOST) {
    const named = showSong && new Set(biggest.map(({ song }) => song.token)).size === 1 && !biggest[0]!.song.video;
    stats.push({ id: "biggest", title: "Biggest single song", winner: who(ids), detail: `${most} points on ${named ? biggest[0]!.song.answer.songTitle : "one song"}` });
  }

  const close = closest(standings);
  if (close) stats.push({ id: "close", title: "So close", winner: close.names, detail: `${plural(close.gap, "point")} apart` });

  const quick = songs.flatMap((song) => (song.video ? [] : rightOn(song).flatMap((id) => (song.buzzedAt?.[id] === undefined ? [] : [{ id, at: song.buzzedAt[id] }]))));
  const fastest = quick.sort((a, b) => a.at - b.at)[0];
  if (fastest) stats.push({ id: "fastest", title: "Fastest buzzer", winner: who([fastest.id]), detail: `Right after ${fastest.at.toFixed(1)} seconds` });

  return stats;
}
