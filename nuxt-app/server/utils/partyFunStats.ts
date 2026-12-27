import type { PartyMark } from "./partyPoints.ts";
import type { PartySession, PartySessionSong } from "./partySessionLog.ts";

export interface PartyFunStat {
  id: string;
  title: string;
  /** Who or what won it. */
  winner: string;
  detail: string;
}

const STATS_SHOWN = 8;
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

function listed(names: string[]): string {
  if (names.length > NAMES_SHOWN) return `${names.slice(0, NAMES_SHOWN).join(", ")} +${names.length - NAMES_SHOWN}`;
  return names.join(" & ");
}

const SPECIALISTS: readonly { mark: PartyMark; title: string; noun: string }[] = [
  { mark: "slot", title: "Counting expert", noun: "OP/ED numbers" },
  { mark: "artist", title: "Voice detective", noun: "artists" },
  { mark: "song", title: "Song title scholar", noun: "song titles" },
  { mark: "anime", title: "Walking anime database", noun: "anime" },
];

/** Fun facts about the game being scored, best first. Only songs already revealed count, so nothing is given away. */
export function funStats(session: PartySession, shown: { anime: boolean; artist: boolean }): PartyFunStat[] {
  const songs = session.songs.filter((song) => song.game === session.game && song.revealed);
  const who = (ids: number[]) => listed(ids.map((id) => session.names[id] ?? "Player"));
  const title = (song: PartySessionSong) => song.answer.animeTitleEnglish || song.answer.animeTitleRomaji;
  const stats: PartyFunStat[] = [];
  const add = (id: string, heading: string, winner: string, detail: string) => stats.push({ id, title: heading, winner, detail });

  const streak = top(longestStreaks(songs), 2);
  if (streak) add("streak", "Hottest streak", who(streak.keys), `Scored ${streak.count} songs in a row`);

  const artists = shown.artist ? top(tally(songs.filter((song) => !song.video).map((song) => song.answer.artistName).filter((name) => name && name.toLowerCase() !== "unknown artist")), 2) : null;
  if (artists) add("artist", "Most heard artist", listed(artists.keys), plural(artists.count, "song"));

  const hauls = new Map<number, { points: number; song: PartySessionSong }>();
  for (const song of songs) {
    for (const id of scorersOf(song)) if (song.points[id]! > (hauls.get(id)?.points ?? 0)) hauls.set(id, { points: song.points[id]!, song });
  }
  const haul = top(new Map([...hauls].map(([id, { points }]) => [id, points])), 2);
  if (haul) {
    const only = haul.keys.length === 1 && shown.anime ? ` on ${title(hauls.get(haul.keys[0]!)!.song)}` : " on one song";
    add("haul", "Biggest haul", who(haul.keys), `+${haul.count}${only}`);
  }

  const solo = top(tally(songs.map(scorersOf).filter((ids) => ids.length === 1).flat()), 2);
  if (solo && Object.keys(session.names).length > 1) add("solo", "Lone wolf", who(solo.keys), `The only one to score on ${plural(solo.count, "song")}`);

  const specialists = SPECIALISTS.flatMap(({ mark, ...stat }) => {
    const best = top(tally(songs.flatMap((song) => Object.entries(song.marks).filter(([, marks]) => marks[mark] !== undefined).map(([id]) => Number(id)))), 2);
    return best ? [{ ...stat, mark, best }] : [];
  });
  for (const { mark, title: heading, noun, best } of specialists) {
    add(`mark-${mark}`, heading, who(best.keys), `${best.count} ${noun} right`);
  }

  const wrong = top(tally(songs.flatMap((song) => song.wrongBuzzes)), 2);
  if (wrong) add("wrong", "Itchy buzzer finger", who(wrong.keys), `${wrong.count} wrong buzzes`);

  // Without a single point, "nobody got it" only says nobody was keeping score.
  const scored = songs.filter((song) => scorersOf(song).length);
  if (scored.length) {
    const missed = songs.filter((song) => !scorersOf(song).length);
    if (missed.length) add("stumper", "Stumped everyone", shown.anime && missed.length === 1 ? title(missed[0]!) : plural(missed.length, "song"), "Nobody scored");
    const crowd = scored.reduce((best, song) => (scorersOf(song).length > scorersOf(best).length ? song : best));
    if (shown.anime && scorersOf(crowd).length > 2) add("crowd", "Crowd pleaser", title(crowd), `${scorersOf(crowd).length} players scored on it`);
  }

  const shows = shown.anime ? top(tally(songs.filter((song) => !song.video).map(title).filter(Boolean)), 2) : null;
  if (shows) add("anime", "Most played anime", listed(shows.keys), plural(shows.count, "song"));

  const years = shown.anime ? songs.flatMap((song) => song.answer.facts.year ?? []) : [];
  const decade = top(tally(years.map((year) => Math.floor(year / 10) * 10)), 3);
  if (decade) add("decade", "Decade of the night", listed(decade.keys.map((year) => `${year}s`)), `${decade.count} of ${plural(songs.length, "song")}`);

  return stats.slice(0, STATS_SHOWN);
}
