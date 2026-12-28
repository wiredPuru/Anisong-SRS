import { NAME_CATEGORIES, type NameCategory } from "./partyChoices.ts";

/** What the host can mark a player right for on one song. */
export const ANSWER_CATEGORIES = ["anime", "slot", "song", "artist"] as const;
export type AnswerCategory = (typeof ANSWER_CATEGORIES)[number];
/** "choice" is the multiple choice question, whose worth depends on what it asks; "own" is the bonus for a song the player looted. */
export type PartyMark = AnswerCategory | "choice" | "own";

export const NUMBER_CATEGORIES = ["year", "score"] as const;
export type NumberCategory = (typeof NUMBER_CATEGORIES)[number];
/** A guess gets the best one it qualifies for, never several together. */
export interface NumberPoints {
  exact: number;
  /** For the closest guess; everyone tied for it gets this. */
  closest: number;
  /** For any guess at most `within` off. */
  near: number;
  within: number;
}
export interface OtherPoints {
  /** Taken away for a wrong buzz. */
  wrongBuzz: number;
  /** What the scoreboard's plus and minus buttons change. */
  step: number;
  /** Seconds before someone who answered on a YouTube video can buzz again; 0 for none. */
  cooldown: number;
}

export interface PartyPoints {
  /** Zero leaves a category out: no toggle on the scoreboard, no box on the phones. */
  answers: Record<AnswerCategory, number>;
  choices: Record<NameCategory, number>;
  /** Years and scores, which phones enter as a number. */
  numbers: Record<NumberCategory, NumberPoints>;
  other: OtherPoints;
}

export const POINTS_MAX = 100;
export const DEFAULT_POINTS: PartyPoints = {
  answers: { anime: 1, slot: 1, song: 1, artist: 1 },
  choices: { title: 1, song: 1, artist: 1, studio: 1 },
  numbers: {
    year: { exact: 2, closest: 1, near: 0, within: 1 },
    score: { exact: 2, closest: 1, near: 0, within: 5 },
  },
  other: { wrongBuzz: 0, step: 1, cooldown: 4 },
};

/** What the host can mark; the own-card bonus comes by itself. */
export function isPartyMark(value: unknown): value is Exclude<PartyMark, "own"> {
  return value === "choice" || ANSWER_CATEGORIES.includes(value as AnswerCategory);
}

function parseGroup<K extends string>(raw: unknown, keys: readonly K[]): Record<K, number> | null {
  if (typeof raw !== "object" || raw === null) return null;
  const values = raw as Record<string, unknown>;
  const valid = keys.every((key) => Number.isInteger(values[key]) && (values[key] as number) >= 0 && (values[key] as number) <= POINTS_MAX);
  return valid ? (Object.fromEntries(keys.map((key) => [key, values[key]])) as Record<K, number>) : null;
}

const NUMBER_KEYS = ["exact", "closest", "near", "within"] as const;
const OTHER_KEYS = ["wrongBuzz", "step", "cooldown"] as const;

export function parsePartyPoints(raw: unknown): PartyPoints | { error: string } {
  const body = (raw ?? {}) as Record<string, unknown>;
  const numbers = (body.numbers ?? {}) as Record<string, unknown>;
  const answers = parseGroup(body.answers, ANSWER_CATEGORIES);
  const choices = parseGroup(body.choices, NAME_CATEGORIES);
  const year = parseGroup(numbers.year, NUMBER_KEYS);
  const score = parseGroup(numbers.score, NUMBER_KEYS);
  const other = parseGroup(body.other, OTHER_KEYS);
  if (!answers || !choices || !year || !score || !other) return { error: `every value needs a whole number from 0 to ${POINTS_MAX}` };
  if (other.step === 0) return { error: "step must be at least 1" };
  return { answers, choices, numbers: { year, score }, other };
}

/** Saved values from before years, scores, buzzes and the cooldown had their own, with those filled in. */
export function upgradeSavedPoints(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;
  return { numbers: DEFAULT_POINTS.numbers, ...raw, other: { ...DEFAULT_POINTS.other, ...(raw as { other?: object }).other } };
}

export interface NumberResult {
  kind: "exact" | "closest" | "near";
  points: number;
}

/** What one guess earned; `picks` holds everyone's, since the closest depends on them all. */
export function numberResult(rules: NumberPoints, correct: number, pick: number, picks: number[]): NumberResult | null {
  const off = Math.abs(pick - correct);
  // Someone being right on does not take the closest away from the rest.
  const best = Math.min(...picks.map((other) => Math.abs(other - correct)).filter((distance) => distance > 0));
  const closest = off === 0 || off === best ? rules.closest : 0;
  const near = off <= rules.within ? rules.near : 0;
  const points = Math.max(off === 0 ? rules.exact : 0, closest, near);
  if (off === 0) return { kind: "exact", points };
  if (points === 0) return null;
  return { kind: closest > 0 ? "closest" : "near", points };
}
