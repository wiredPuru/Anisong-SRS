import { GRADING_CATEGORIES } from "./gradingCriterion.ts";
import type { RoundResults } from "./study.ts";

export interface ReviewBody {
  cardId: number;
  results: RoundResults;
}

/** Validates a POST /api/study/review body, returning an error message when it is unusable. */
export function parseReviewBody(body: unknown): ReviewBody | { error: string } {
  const { cardId, results } = (typeof body === "object" && body !== null ? body : {}) as { cardId?: unknown; results?: unknown };
  if (typeof cardId !== "number") return { error: "cardId is required and must be a number" };
  const entries = typeof results === "object" && results !== null ? Object.entries(results) : [];
  if (entries.length === 0) return { error: "results must grade at least one category" };
  for (const [category, result] of entries) {
    if (!(GRADING_CATEGORIES as readonly string[]).includes(category)) return { error: `results can only grade ${GRADING_CATEGORIES.join(", ")}` };
    if (result !== "pass" && result !== "fail") return { error: "each result must be 'pass' or 'fail'" };
  }
  return { cardId, results: Object.fromEntries(entries) as RoundResults };
}
