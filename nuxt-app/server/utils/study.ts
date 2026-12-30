import { db } from "../db/client.ts";
import { reviewLog } from "../db/schema.ts";
import { readTrackState, writeTrackState, type ScheduleKey } from "./cardTrack.ts";
import { getCardWithDetails } from "./cards.ts";
import type { CardWithDetails } from "./cards.ts";
import { DEFAULT_GRADING_CRITERION, GRADING_CATEGORIES, type GradingCategory, type GradingCriterion } from "./gradingCriterion.ts";
import { getBoxOneStreakRequired } from "./mediaLibrary.ts";

const MAX_BOX = 5;
const INTERVAL_DAYS: Record<number, number> = { 1: 0, 2: 1, 3: 3, 4: 7, 5: 14 };

export function computeNextBoxState(
  currentBox: number,
  currentStreak: number,
  result: "pass" | "fail",
  requiredStreak: number,
): { box: number; nextReviewAt: Date; streak: number } {
  let box: number;
  let streak: number;

  if (result === "fail") {
    box = 1;
    streak = 0;
  } else if (currentBox === 1) {
    const nextStreak = currentStreak + 1;
    if (nextStreak >= requiredStreak) {
      box = 2;
      streak = 0;
    } else {
      box = 1;
      streak = nextStreak;
    }
  } else {
    box = Math.min(currentBox + 1, MAX_BOX);
    streak = 0;
  }

  // Same clock time some days on; the card comes due when that study day begins.
  const nextReviewAt = new Date();
  nextReviewAt.setDate(nextReviewAt.getDate() + (INTERVAL_DAYS[box] ?? 0));
  return { box, nextReviewAt, streak };
}

export type RecordReviewResult = { notFound: true } | { card: CardWithDetails; reviewLogId: number };

export function recordReview(
  cardId: number,
  result: "pass" | "fail",
  criterion: GradingCriterion = DEFAULT_GRADING_CRITERION,
  schedule: ScheduleKey = null,
): RecordReviewResult {
  const requiredStreak = getBoxOneStreakRequired();
  const reviewLogId = db.transaction(() => {
    const existing = readTrackState(cardId, criterion, schedule);
    if (!existing) return undefined;

    const next = computeNextBoxState(existing.box, existing.streak, result, requiredStreak);
    writeTrackState(cardId, criterion, next, schedule);
    return db
      .insert(reviewLog)
      .values({
        cardId,
        result,
        boxBefore: existing.box,
        boxAfter: next.box,
        criterion,
        streakBefore: existing.streak,
        nextReviewAtBefore: existing.nextReviewAt,
        schedule,
      })
      .returning({ id: reviewLog.id })
      .get().id;
  });

  if (reviewLogId === undefined) return { notFound: true };
  return { card: getCardWithDetails(cardId, criterion, schedule)!, reviewLogId };
}

/** How each thing a card was asked went. */
export type RoundResults = Partial<Record<GradingCategory, "pass" | "fail">>;

/** Saves one round, each category on its own schedule: a wrong artist never sets the anime title back. */
export function recordRound(cardId: number, results: RoundResults, schedule: ScheduleKey = null): { notFound: true } | { reviewLogIds: number[] } {
  return db.transaction(() => {
    const reviewLogIds: number[] = [];
    for (const category of GRADING_CATEGORIES) {
      const result = results[category];
      if (!result) continue;
      const saved = recordReview(cardId, result, category, schedule);
      if ("notFound" in saved) return saved;
      reviewLogIds.push(saved.reviewLogId);
    }
    return { reviewLogIds };
  });
}
