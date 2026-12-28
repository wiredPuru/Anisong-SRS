import { titleKey } from "./textMatch.ts";
import { themeSlotType, type ThemeSlotType } from "./themeSlot.ts";

/** One answer a guess-the-anime video put on screen, as written there. */
export interface VideoAnswer {
  anime: string | null;
  type: ThemeSlotType | null;
  number: number | null;
  song: string | null;
  artist: string | null;
}

/** An answer and the seconds it is on screen. */
export interface TimedVideoAnswer extends VideoAnswer {
  start: number;
  end: number;
}

/** An answer as Claude gave it, with the numbers of its first and last frame. */
export interface FramedVideoAnswer extends VideoAnswer {
  first: number | null;
  last: number | null;
}

export const ANSWER_PROMPT = `These are frames, in order, from an anime music quiz video. After each guess it shows the answer on screen: usually the anime's title, and often which opening or ending it is, the song and the artist.
List every answer shown, once each, in order. Copy the text exactly as written; do not correct it, and do not name a song from the picture alone. Use null for what is not shown.
Answer with only a JSON array: [{"first": 6, "last": 8, "anime": "..." | null, "type": "OP" | "ED" | "IN" | null, "number": 2 | null, "song": "..." | null, "artist": "..." | null}]
"first" and "last" are the numbers of the first and last frame that show that answer. "type" is IN for an insert song. For a line such as "Title" by Name, "song" is Title without the quotes and "artist" is Name. An empty array means no answers are shown.`;

const TEXT_MAX = 200;

function cleanText(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, TEXT_MAX) : "";
  return text || null;
}

const QUOTED = /^[`'"\u2018\u201C\u300C](.+)[`'"\u2019\u201D\u300D]$/;
const SONG_BY_ARTIST = /^([`'"\u2018\u201C\u300C].+[`'"\u2019\u201D\u300D])\s+by\s+(.+)$/i;

/** Splits a song line that was copied whole, and drops the quotes around a title. */
function songLine(song: string | null, artist: string | null): Pick<VideoAnswer, "song" | "artist"> {
  const line = artist ? null : SONG_BY_ARTIST.exec(song ?? "");
  const title = line ? line[1]! : song;
  return { song: title?.replace(QUOTED, "$1") ?? null, artist: line ? line[2]! : artist };
}

const countingNumber = (value: unknown) => (Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : null);

function toAnswer(value: unknown): FramedVideoAnswer | null {
  if (typeof value !== "object" || value === null) return null;
  const { first, last, anime, type, number, song, artist } = value as Record<string, unknown>;
  const answer: FramedVideoAnswer = {
    first: countingNumber(first),
    last: countingNumber(last),
    anime: cleanText(anime),
    type: type === "OP" || type === "ED" || type === "IN" ? type : null,
    number: countingNumber(number),
    ...songLine(cleanText(song), cleanText(artist)),
  };
  return answer.anime || answer.song ? answer : null;
}

/** The answers in a reply, or null when it holds no list. */
export function parseAnswerReply(text: string): FramedVideoAnswer[] | null {
  const from = text.indexOf("[");
  const to = text.lastIndexOf("]");
  if (from < 0 || to < from) return null;
  try {
    const list: unknown = JSON.parse(text.slice(from, to + 1));
    return Array.isArray(list) ? list.flatMap((entry) => toAnswer(entry) ?? []) : null;
  } catch {
    return null;
  }
}

/** Turns a piece's frame numbers into seconds of the video. One without a usable number goes right after the answer before it. */
export function timeAnswers(answers: FramedVideoAnswer[], frames: number, pieceStart: number, secondsPerFrame: number): TimedVideoAnswer[] {
  let before = 1;
  return answers.map(({ first, last, ...answer }) => {
    const from = Math.max(before, Math.min(first ?? before, frames));
    const to = Math.max(from, Math.min(last ?? from, frames));
    before = to;
    return { ...answer, start: pieceStart + (from - 1) * secondsPerFrame, end: pieceStart + to * secondsPerFrame };
  });
}

/** Whether saved answers say when they are shown. Those read for a set list before times were kept do not. */
export const hasTimes = (answers: (VideoAnswer | TimedVideoAnswer)[]): answers is TimedVideoAnswer[] =>
  answers.every((answer) => "start" in answer && "end" in answer);

const known = ({ anime, type, number, song, artist }: VideoAnswer) => [anime, type, number, song, artist].filter((value) => value !== null).length;

/** Joins the pieces a video was read in: an answer on screen across a cut is read twice. */
export function joinAnswers(pieces: TimedVideoAnswer[][]): TimedVideoAnswer[] {
  const joined: TimedVideoAnswer[] = [];
  for (const piece of pieces) {
    piece.forEach((answer, i) => {
      const last = joined.at(-1);
      const across = i === 0 && last && similarity(last.anime, answer.anime) >= 0.8 && (!last.song || !answer.song || similarity(last.song, answer.song) >= 0.8);
      if (!across) joined.push(answer);
      else joined[joined.length - 1] = { ...(known(answer) > known(last) ? answer : last), start: last.start, end: answer.end };
    });
  }
  return joined;
}

const pairsOf = new Map<string, Set<string>>();
function pairs(key: string): Set<string> {
  let found = pairsOf.get(key);
  if (!found) {
    found = new Set();
    for (let i = 0; i < key.length - 1; i++) found.add(key.slice(i, i + 2));
    if (pairsOf.size > 50_000) pairsOf.clear();
    pairsOf.set(key, found);
  }
  return found;
}

/** 0 to 1: how alike two titles are, forgiving a misread letter. */
export function similarity(a: string | null, b: string | null): number {
  const left = titleKey(a);
  const right = titleKey(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const small = pairs(left);
  const large = pairs(right);
  if (!small.size || !large.size) return 0;
  let shared = 0;
  for (const pair of small) if (large.has(pair)) shared++;
  return (2 * shared) / (small.size + large.size);
}

/** A song that could be the one in the video. */
export interface MatchCandidate {
  aniListId: number | null;
  animeTitles: string[];
  themeSlot: string;
  songTitles: string[];
  artistName: string;
}

const best = (read: string | null, titles: string[]) => Math.max(0, ...titles.map((title) => similarity(read, title)));

function artistLikeness(read: string | null, credited: string): number {
  const a = titleKey(read);
  const b = titleKey(credited);
  if (a && b && Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a))) return 1;
  return similarity(read, credited);
}

const SONG_ALIKE = 0.8;
const BACKED_UP = 0.6;

function rate(answer: VideoAnswer, candidate: MatchCandidate): number | null {
  const song = best(answer.song, candidate.songTitles);
  const anime = best(answer.anime, candidate.animeTitles);
  const artist = artistLikeness(answer.artist, candidate.artistName);
  const sameType = answer.type !== null && themeSlotType(candidate.themeSlot) === answer.type;
  // Videos leave the number out for a show's only opening.
  const sameNumber = sameType && (answer.type === "IN" || Number(/\d+/.exec(candidate.themeSlot)?.[0]) === (answer.number ?? 1));
  const bySong = song >= SONG_ALIKE && (anime >= BACKED_UP || artist >= BACKED_UP);
  // The song's title can be written another way, or not shown; then the rest has to be exact.
  const bySlot = anime === 1 && sameNumber && answer.type !== "IN" && (answer.song === null || artist >= BACKED_UP);
  if (!bySong && !bySlot) return null;
  return song * 3 + anime * 3 + artist + (sameType ? 0.5 : 0) + (sameNumber ? 0.5 : 0);
}

/** The candidate that is this answer, or null when none is surely it. Earlier candidates win a tie. */
export function pickMatch<T extends MatchCandidate>(answer: VideoAnswer, candidates: T[]): { match: T; score: number } | null {
  const rated = candidates.flatMap((match) => {
    const score = rate(answer, match);
    return score === null ? [] : [{ match, score }];
  });
  // With no song to go by, two shows sharing a title cannot be told apart.
  if (!answer.song && new Set(rated.map(({ match }) => match.aniListId)).size > 1) return null;
  return rated.reduce<{ match: T; score: number } | null>((top, next) => (top && top.score >= next.score ? top : next), null);
}

/** A match that nothing found elsewhere could beat. */
export const isExact = (answer: VideoAnswer, candidate: MatchCandidate): boolean =>
  best(answer.song, candidate.songTitles) === 1 && best(answer.anime, candidate.animeTitles) === 1;

export const answerSlot = ({ type, number }: VideoAnswer): string | null => (type && type !== "IN" && number ? `${type}${number}` : type);

/** The word of a title most likely to find it alone, or null when none is long enough. */
export function longestWord(title: string | null): string | null {
  const words = title?.match(/[\p{Letter}\p{Number}]{5,}/gu) ?? [];
  return words.reduce<string | null>((longest, word) => (longest && longest.length >= word.length ? longest : word), null);
}
