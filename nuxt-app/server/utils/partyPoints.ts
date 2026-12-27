import { CHOICE_CATEGORIES, type ChoiceCategory } from "./partyChoices.ts";

/** What the host can mark a player right for on one song. */
export const ANSWER_CATEGORIES = ["anime", "slot", "song", "artist"] as const;
export type AnswerCategory = (typeof ANSWER_CATEGORIES)[number];
/** "choice" is the multiple choice question, whose worth depends on what it asks. */
export type PartyMark = AnswerCategory | "choice";

export interface PartyPoints {
  /** Zero leaves a category out: no toggle on the scoreboard, no box on the phones. */
  answers: Record<AnswerCategory, number>;
  choices: Record<ChoiceCategory, number>;
}

export const POINTS_MAX = 100;
export const DEFAULT_POINTS: PartyPoints = {
  answers: { anime: 1, slot: 1, song: 1, artist: 1 },
  choices: { title: 1, song: 1, artist: 1, studio: 1, year: 1, score: 1 },
};

export function isPartyMark(value: unknown): value is PartyMark {
  return value === "choice" || ANSWER_CATEGORIES.includes(value as AnswerCategory);
}

function parseGroup<K extends string>(raw: unknown, keys: readonly K[]): Record<K, number> | null {
  if (typeof raw !== "object" || raw === null) return null;
  const values = raw as Record<string, unknown>;
  const valid = keys.every((key) => Number.isInteger(values[key]) && (values[key] as number) >= 0 && (values[key] as number) <= POINTS_MAX);
  return valid ? (Object.fromEntries(keys.map((key) => [key, values[key]])) as Record<K, number>) : null;
}

export function parsePartyPoints(raw: unknown): PartyPoints | { error: string } {
  const { answers, choices } = (raw ?? {}) as Record<string, unknown>;
  const parsedAnswers = parseGroup(answers, ANSWER_CATEGORIES);
  const parsedChoices = parseGroup(choices, CHOICE_CATEGORIES);
  if (!parsedAnswers || !parsedChoices) return { error: `every category needs a whole number from 0 to ${POINTS_MAX}` };
  return { answers: parsedAnswers, choices: parsedChoices };
}
