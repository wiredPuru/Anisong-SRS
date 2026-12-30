import { and, asc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../db/client.ts";
import { card, reviewLog } from "../db/schema.ts";
import { getDueCardCount, getWithheldNewCount, inRotation, type StudyScope } from "./cards.ts";
import { trackNextReviewAtExpr } from "./cardTrack.ts";
import { studyDayStart } from "./dayStart.ts";
import { criterionCategories, type GradingCriterion } from "./gradingCriterion.ts";
import { anyDeckMembers, isNewCondition, listFeeds } from "./newCards.ts";

/** Where a deck stands once nothing in it is due. */
export interface StudyDay {
  /** Cards of it reviewed today. */
  studied: number;
  /** When the study day begins that next has something of it; null when nothing is coming. */
  nextAt: Date | null;
}

/** Null while anything is still due, so a filtered or buried session never reads as a finished day. */
export function getStudyDay(scope: StudyScope, criterion: GradingCriterion, now: Date = new Date()): StudyDay | null {
  if (getDueCardCount(scope, false, criterion) > 0) return null;
  const feeds = listFeeds(criterion, scope.type === "all" ? null : scope);
  const categories = criterionCategories(criterion);
  const schedule = feeds[0]?.schedule ?? null;
  const tomorrow = studyDayStart(now, 1);

  const { studied } = db
    .select({ studied: sql<number>`count(distinct ${reviewLog.cardId})`.mapWith(Number) })
    .from(reviewLog)
    .innerJoin(card, eq(reviewLog.cardId, card.id))
    .where(and(gte(reviewLog.reviewedAt, studyDayStart(now)), inArray(reviewLog.criterion, categories), schedule ? eq(reviewLog.schedule, schedule) : isNull(reviewLog.schedule), anyDeckMembers(feeds)))
    .get()!;

  const upcoming = categories.flatMap((category) => {
    const decks = feeds.filter((feed) => feed.serves.includes(category));
    const nextAt = trackNextReviewAtExpr(category, schedule);
    const isLater = gte(sql`${nextAt}`, Math.floor(tomorrow.getTime() / 1000));
    const row = db
      .select({ nextAt })
      .from(card)
      .where(and(anyDeckMembers(decks), inRotation(), sql`not (${isNewCondition(category, schedule)})`, isLater))
      .orderBy(asc(nextAt))
      .limit(1)
      .get();
    return row ? [studyDayStart(row.nextAt as Date)] : [];
  });
  // The daily number starts over with the study day, so new cards it held back come then.
  if (feeds.some((feed) => feed.newCardsPerDay > 0) && getWithheldNewCount(scope, criterion) > 0) upcoming.push(tomorrow);

  return { studied, nextAt: upcoming.length ? new Date(Math.min(...upcoming.map(Number))) : null };
}
