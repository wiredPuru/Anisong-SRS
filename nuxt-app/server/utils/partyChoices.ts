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
export const CHOICE_CATEGORIES = [...NAME_CATEGORIES, "year", "score", "season", "format"] as const;
export type ChoiceCategory = (typeof CHOICE_CATEGORIES)[number];
export type ChoiceDecoys = Record<NameCategory, string[]>;

export interface PartyChoices {
  category: ChoiceCategory;
  question: string;
  options: string[];
  /** Index of the right option; it leaves the server only with the reveal. */
  correct: number;
  /** Who wrote the wrong options; null when they are simply ranges or fixed names. */
  source: "claude" | "library" | null;
}

const QUESTIONS: Record<ChoiceCategory, string> = {
  title: "Which anime is this?",
  song: "What is this song called?",
  artist: "Who performs this song?",
  studio: "Which studio made this anime?",
  year: "When did this anime come out?",
  score: "What is its score on AniList?",
  season: "Which season did it premiere in?",
  format: "What kind of anime is it?",
};
const SEASONS = ["WINTER", "SPRING", "SUMMER", "FALL"];
const SEASON_NAMES = ["Winter", "Spring", "Summer", "Fall"];
const FORMAT_NAMES: Record<string, string> = {
  TV: "TV series",
  TV_SHORT: "TV short",
  MOVIE: "Movie",
  SPECIAL: "Special",
  OVA: "OVA",
  ONA: "ONA (web series)",
  MUSIC: "Music video",
};
const YEARS_PER_RANGE = 3;
const POINTS_PER_RANGE = 5;
/** Shorter titles than this turn up inside unrelated ones, so they say nothing about sharing a series. */
const SERIES_KEY_MIN = 5;

export function isChoiceCategory(value: unknown): value is ChoiceCategory {
  return CHOICE_CATEGORIES.includes(value as ChoiceCategory);
}

export function isNameCategory(category: ChoiceCategory): category is NameCategory {
  return NAME_CATEGORIES.includes(category as NameCategory);
}

/** Ranges that sit side by side, low to high, one of them holding the value. */
export function rangeOptions(value: number, width: number, min: number, max: number, seed: string): { from: number; to: number }[] {
  const span = width * CHOICE_COUNT;
  const low = Math.max(Math.min(min, value), value - span + 1);
  const high = Math.max(low, Math.min(Math.max(max, value) - span + 1, value));
  const base = low + Math.floor(seededRandom(seed)() * (high - low + 1));
  return Array.from({ length: CHOICE_COUNT }, (_, i) => ({ from: base + i * width, to: base + (i + 1) * width - 1 }));
}

/** A question that needs no made-up names: ranges, seasons and formats. Null when the show lacks the fact. */
export function factChoices(category: ChoiceCategory, answer: PartyAnswer, seed: string, thisYear: number): PartyChoices | null {
  const { year, averageScore, season, format } = answer.facts;
  const ask = (options: string[], correct: number): PartyChoices => ({ category, question: QUESTIONS[category], options, correct, source: null });
  if (category === "year" && year !== null) {
    const ranges = rangeOptions(year, YEARS_PER_RANGE, 1960, thisYear, seed);
    return ask(ranges.map(({ from, to }) => `${from} to ${to}`), ranges.findIndex(({ to }) => year <= to));
  }
  if (category === "score" && averageScore !== null) {
    const ranges = rangeOptions(averageScore, POINTS_PER_RANGE, 40, 99, seed);
    return ask(ranges.map(({ from, to }) => `${from} to ${to}%`), ranges.findIndex(({ to }) => averageScore <= to));
  }
  if (category === "season" && season !== null && SEASONS.includes(season)) return ask([...SEASON_NAMES], SEASONS.indexOf(season));
  if (category === "format" && format !== null && FORMAT_NAMES[format]) {
    const right = FORMAT_NAMES[format];
    const random = seededRandom(seed);
    const others = shuffle(Object.values(FORMAT_NAMES).filter((name) => name !== right), random).slice(0, CHOICE_COUNT - 1);
    const options = shuffle([right, ...others], random);
    return ask(options, options.indexOf(right));
  }
  return null;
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
  return { category, question: QUESTIONS[category], options, correct: options.indexOf(right[0]!), source: written.length ? "claude" : "library" };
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
