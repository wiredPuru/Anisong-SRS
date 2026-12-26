import { parseGradingCriterion, type GradingCriterion } from "./gradingCriterion.ts";

export interface DeckPatchBody {
  id: number;
  name?: string;
  gradingCriterion?: GradingCriterion;
  newCardsPerDay?: number;
}

export const MAX_NEW_CARDS_PER_DAY = 999;

/** Validates a PATCH /api/decks body, returning an error message when it is unusable. */
export function parseDeckPatchBody(body: unknown): DeckPatchBody | { error: string } {
  if (typeof body !== "object" || body === null) {
    return { error: "id is required and must be a number" };
  }
  const { id, name, gradingCriterion: criterionRaw, newCardsPerDay } = body as {
    id?: unknown;
    name?: unknown;
    gradingCriterion?: unknown;
    newCardsPerDay?: unknown;
  };

  if (typeof id !== "number") return { error: "id is required and must be a number" };
  if (name === undefined && criterionRaw === undefined && newCardsPerDay === undefined) {
    return { error: "name, gradingCriterion or newCardsPerDay is required" };
  }
  if (name !== undefined && typeof name !== "string") return { error: "name must be a string" };

  const parsed: DeckPatchBody = { id };
  if (name !== undefined) parsed.name = name;
  if (criterionRaw !== undefined) {
    const criterion = parseGradingCriterion(criterionRaw);
    if (!criterion) return { error: "gradingCriterion must be a valid grading criterion, such as 'title' or 'title+song'" };
    parsed.gradingCriterion = criterion;
  }
  if (newCardsPerDay !== undefined) {
    if (typeof newCardsPerDay !== "number" || !Number.isInteger(newCardsPerDay) || newCardsPerDay < 0 || newCardsPerDay > MAX_NEW_CARDS_PER_DAY) {
      return { error: `New cards per day must be a whole number from 0 to ${MAX_NEW_CARDS_PER_DAY}.` };
    }
    parsed.newCardsPerDay = newCardsPerDay;
  }
  return parsed;
}
