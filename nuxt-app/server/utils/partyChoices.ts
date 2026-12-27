import type { PartyAnswer } from "./partyGame.ts";
import type { PartyAnimeDetails } from "./partyLightning.ts";

export const CHOICE_COUNT = 4;
/** How many of the closest look-alikes the decoys are drawn from. */
const LOOKALIKE_POOL = 12;

export interface ChoiceCandidate {
  title: string;
  details: PartyAnimeDetails;
}

function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/** Higher means more alike: shared genres and tags matter most, then format and air year. */
export function similarity(a: PartyAnimeDetails, b: PartyAnimeDetails): number {
  const genres = new Set(a.genres);
  const tags = new Set(a.tags.filter((tag) => tag.rank >= 50).map((tag) => tag.name));
  let score = 0;
  for (const genre of b.genres) if (genres.has(genre)) score += 3;
  for (const tag of b.tags) if (tag.rank >= 50 && tags.has(tag.name)) score += 2;
  if (a.format && a.format === b.format) score += 1;
  if (a.year && b.year) score += Math.max(0, 3 - Math.abs(a.year - b.year) / 3);
  return score;
}

/**
 * The right title plus decoys, in an order fixed per song. Decoys come from the
 * closest look-alikes, so the options are hard to tell apart; a correct answer
 * with no details falls back to random shows.
 */
export function pickChoices(
  correctTitle: string,
  correctDetails: PartyAnimeDetails,
  candidates: ChoiceCandidate[],
  seed: string,
  count = CHOICE_COUNT,
): string[] {
  const random = seededRandom(seed);
  const taken = new Set([correctTitle.toLowerCase()]);
  const unique = candidates.filter((candidate) => {
    const key = candidate.title.toLowerCase();
    if (!candidate.title || taken.has(key)) return false;
    taken.add(key);
    return true;
  });
  const hasClues = correctDetails.genres.length > 0 || correctDetails.tags.length > 0;
  const ranked = hasClues
    ? unique
        .map((candidate) => ({ candidate, score: similarity(correctDetails, candidate.details) }))
        .sort((x, y) => y.score - x.score)
        .slice(0, LOOKALIKE_POOL)
        .map(({ candidate }) => candidate)
    : unique;
  const decoys = shuffle(ranked, random).slice(0, count - 1).map((candidate) => candidate.title);
  return shuffle([correctTitle, ...decoys], random);
}

export const NAME_CATEGORIES = ["title", "song", "artist", "studio"] as const;
export type NameCategory = (typeof NAME_CATEGORIES)[number];
export const CHOICE_CATEGORIES = [...NAME_CATEGORIES, "year", "score"] as const;
export type ChoiceCategory = (typeof CHOICE_CATEGORIES)[number];
export type ChoiceDecoys = Record<NameCategory, string[]>;

/** How phones enter a year or a score. */
export interface NumberGuess {
  min: number;
  max: number;
  /** Where the slider starts; the same for every song, so it hints at nothing. */
  start: number;
  /** How far off still counts. */
  within: number;
}

export interface PartyChoices {
  category: ChoiceCategory;
  question: string;
  options: string[];
  /** The right option's index, or the right number; it leaves the server only with the reveal. */
  correct: number;
  /** Set when phones enter a number instead of picking an option. */
  guess: NumberGuess | null;
  /** Who wrote the wrong options; null when there are none. */
  source: "claude" | "library" | null;
}

const QUESTIONS: Record<ChoiceCategory, string> = {
  title: "Which anime is this?",
  song: "What is this song called?",
  artist: "Who performs this song?",
  studio: "Which studio made this anime?",
  year: "What year did this anime come out?",
  score: "What is its score on AniList?",
};
/** Shorter titles than this turn up inside unrelated ones, so they say nothing about sharing a series. */
const SERIES_KEY_MIN = 5;

export function isChoiceCategory(value: unknown): value is ChoiceCategory {
  return CHOICE_CATEGORIES.includes(value as ChoiceCategory);
}

export function isNameCategory(category: ChoiceCategory): category is NameCategory {
  return NAME_CATEGORIES.includes(category as NameCategory);
}

const YEAR_START = 2010;
const FIRST_YEAR = 1960;
const SCORE_START = 70;

/** A number the phones enter themselves. Null when the show lacks the fact. */
export function numberChoices(category: ChoiceCategory, answer: PartyAnswer, thisYear: number): PartyChoices | null {
  const { year, averageScore } = answer.facts;
  const ask = (correct: number, guess: NumberGuess): PartyChoices => ({ category, question: QUESTIONS[category], options: [], correct, guess, source: null });
  if (category === "year" && year !== null) {
    return ask(year, { min: Math.min(FIRST_YEAR, year), max: Math.max(thisYear, year), start: YEAR_START, within: 1 });
  }
  if (category === "score" && averageScore !== null) return ask(averageScore, { min: 1, max: 100, start: SCORE_START, within: 5 });
  return null;
}

/** Whether a phone's answer is one the question takes. */
export function pickAllowed(choices: PartyChoices, pick: number): boolean {
  if (!Number.isInteger(pick)) return false;
  return choices.guess ? pick >= choices.guess.min && pick <= choices.guess.max : pick >= 0 && pick < choices.options.length;
}

export function pickIsRight(choices: PartyChoices, pick: number): boolean {
  return Math.abs(pick - choices.correct) <= (choices.guess?.within ?? 0);
}

/** The right name, and every other name that would be right too. */
export function rightNames(category: NameCategory, answer: PartyAnswer): string[] {
  const names = {
    title: [answer.animeTitleEnglish, answer.animeTitleRomaji, answer.animeTitleNative],
    song: [answer.songTitle],
    artist: answer.artistName === "Unknown Artist" ? [] : [answer.artistName],
    studio: answer.facts.studios,
  }[category];
  return names.filter((name) => name.trim() !== "");
}

function nameKey(name: string): string {
  const key = name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  return key || name.trim();
}

function sameSeries(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= SERIES_KEY_MIN && long.includes(short);
}

/** The right name among wrong ones, taking Claude's first and the library's for any gap. */
export function nameChoices(category: NameCategory, answer: PartyAnswer, claude: string[], library: string[], seed: string): PartyChoices | null {
  const right = rightNames(category, answer);
  if (!right.length) return null;
  const rightKeys = right.map(nameKey);
  const taken = new Set(rightKeys);
  const usable = (name: string) => {
    const key = nameKey(name);
    if (!name.trim() || taken.has(key)) return false;
    if (category === "title" && rightKeys.some((other) => sameSeries(key, other))) return false;
    taken.add(key);
    return true;
  };
  const written = claude.filter(usable);
  const decoys = [...written, ...library.filter(usable)].slice(0, CHOICE_COUNT - 1);
  if (!decoys.length) return null;
  const options = shuffle([right[0]!, ...decoys], seededRandom(`${seed}${category}`));
  return { category, question: QUESTIONS[category], options, correct: options.indexOf(right[0]!), guess: null, source: written.length ? "claude" : "library" };
}

/** Library names in an order fixed per song. */
export function shuffleNames(names: string[], seed: string): string[] {
  return shuffle(names, seededRandom(seed));
}

export function choicePrompt(answer: PartyAnswer): string {
  const right = {
    anime: rightNames("title", answer),
    song: answer.songTitle,
    artist: answer.artistName,
    studio: answer.facts.studios,
    year: answer.facts.year,
    format: answer.facts.format,
    tags: answer.facts.tags,
  };
  return [
    "People hear an anime song and pick the right answer from four options. These are the right answers:",
    JSON.stringify(right),
    "Write about 5 wrong options each for the anime title, the song name, the artist and the studio.",
    "Make them believable: real names, from a similar time, genre and popularity, with artists of a similar sound.",
    "Anime titles are official English titles of anime. Song names are real anime songs, written the way the right one is.",
    "Never use another season, film or spin-off of the same series, another name for a right answer, or a studio, artist or song that also belongs to this anime.",
    'Write this JSON once, straight away, with nothing before or after it: {"title":[],"song":[],"artist":[],"studio":[]}',
  ].join("\n");
}

const NAME_MAX = 120;

/** Claude's wrong options; null when the reply is not usable at all. */
export function parseChoiceReply(text: string): ChoiceDecoys | null {
  // It sometimes follows a first answer with a corrected one, so the last readable one counts.
  for (const [json] of [...text.matchAll(/\{[^{}]*\}/g)].reverse()) {
    const decoys = readDecoys(json);
    if (decoys) return decoys;
  }
  return null;
}

function readDecoys(json: string): ChoiceDecoys | null {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
  const names = (value: unknown) =>
    Array.isArray(value) ? value.filter((name): name is string => typeof name === "string" && name.length <= NAME_MAX).map((name) => name.trim()).filter(Boolean) : [];
  const decoys = { title: names(raw.title), song: names(raw.song), artist: names(raw.artist), studio: names(raw.studio) };
  return Object.values(decoys).some((list) => list.length) ? decoys : null;
}
