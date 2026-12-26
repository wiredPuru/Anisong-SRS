import { and, asc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { db } from "../db/client.ts";
import { deck, deckCard, reviewLog } from "../db/schema.ts";
import { trackBoxExpr, trackStreakExpr } from "./cardTrack.ts";
import { DEFAULT_GRADING_CRITERION, type GradingCriterion } from "./gradingCriterion.ts";

export interface PacedDeck {
  id: number;
  newCardsPerDay: number;
}

// Never reviewed on this track. Box and streak count too: clearing the stats
// history empties ReviewLog, and a card already in progress must not turn back
// into a new one and disappear behind a deck's daily number.
export function isNewCondition(criterion: GradingCriterion) {
  const reviewed = db.select({ id: reviewLog.cardId }).from(reviewLog).where(eq(reviewLog.criterion, criterion));
  return and(
    sql`${trackBoxExpr(criterion)} = 1`,
    sql`${trackStreakExpr(criterion)} = 0`,
    sql`${sql.identifier("card")}.${sql.identifier("id")} not in ${reviewed}`,
  )!;
}

/**
 * Decks that add new cards on this track, or just the one asked for. A deck
 * graded on something else only feeds its own sessions, while a plain
 * anime-title deck feeds whatever a library-wide session is asking.
 */
export function listPacedDecks(criterion: GradingCriterion, deckId: number | null = null): PacedDeck[] {
  const scope =
    deckId === null
      ? or(eq(deck.gradingCriterion, criterion), eq(deck.gradingCriterion, DEFAULT_GRADING_CRITERION))
      : eq(deck.id, deckId);
  return db
    .select({ id: deck.id, newCardsPerDay: deck.newCardsPerDay })
    .from(deck)
    .where(and(gt(deck.newCardsPerDay, 0), scope))
    .orderBy(asc(deck.id))
    .all();
}

/** How many of each deck's cards had their first review on this track today. */
export function introducedTodayByDeck(deckIds: readonly number[], criterion: GradingCriterion): Map<number, number> {
  if (deckIds.length === 0) return new Map();
  const startOfToday = Math.floor(new Date().setHours(0, 0, 0, 0) / 1000);
  // A first logged review that started from box 2+ or mid-streak is a card
  // carried over from before the history was cleared, not a new one.
  const firstToday = db
    .select({ cardId: reviewLog.cardId })
    .from(reviewLog)
    .where(eq(reviewLog.criterion, criterion))
    .groupBy(reviewLog.cardId)
    .having(
      sql`min(${reviewLog.reviewedAt}) >= ${startOfToday} and max(case when ${reviewLog.boxBefore} = 1 and coalesce(${reviewLog.streakBefore}, 0) = 0 then 1 else 0 end) = 1`,
    );
  const rows = db
    .select({ deckId: deckCard.deckId, introduced: sql<number>`count(*)`.mapWith(Number) })
    .from(deckCard)
    .where(and(inArray(deckCard.deckId, [...deckIds]), inArray(deckCard.cardId, firstToday)))
    .groupBy(deckCard.deckId)
    .all();
  return new Map(rows.map((row) => [row.deckId, row.introduced]));
}

/**
 * Picks each deck's remaining new cards for today, lowest rank first. The rank
 * holds still all day, so the same cards stay picked as the session goes on.
 */
export function drawNewCards(
  decks: readonly PacedDeck[],
  introduced: ReadonlyMap<number, number>,
  candidates: readonly { deckId: number; cardId: number }[],
  rank: (cardId: number) => number,
): number[] {
  const byDeck = new Map<number, number[]>();
  for (const { deckId, cardId } of candidates) byDeck.set(deckId, [...(byDeck.get(deckId) ?? []), cardId]);
  const picked = new Set<number>();
  for (const { id, newCardsPerDay } of decks) {
    const left = Math.max(newCardsPerDay - (introduced.get(id) ?? 0), 0);
    const ranked = (byDeck.get(id) ?? []).sort((a, b) => rank(a) - rank(b) || a - b);
    for (const cardId of ranked.slice(0, left)) picked.add(cardId);
  }
  return [...picked];
}
