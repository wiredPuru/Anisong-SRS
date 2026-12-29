import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "../db/client.ts";
import { card, deck, deckCard, myDeck, reviewLog, song } from "../db/schema.ts";
import { trackBoxExpr, trackStreakExpr } from "./cardTrack.ts";
import { DEFAULT_GRADING_CRITERION, type GradingCriterion } from "./gradingCriterion.ts";

export interface DeckRef {
  type: "artist" | "anime" | "created";
  id: number;
}

/** A deck in My decks; `id` is its my_deck row. */
export interface PacedDeck {
  id: number;
  deck: DeckRef;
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

/** The cards of one deck, as a condition on the card row alone. */
export function deckMembers({ type, id }: DeckRef) {
  if (type === "created") return inArray(card.id, db.select({ id: deckCard.cardId }).from(deckCard).where(eq(deckCard.deckId, id)));
  const owner = type === "artist" ? song.artistId : song.animeId;
  return inArray(card.songId, db.select({ id: song.id }).from(song).where(eq(owner, id)));
}

/**
 * The decks in My decks that feed this track, or just the one asked for. A deck
 * graded on something else only feeds its own sessions, while a plain
 * anime-title deck feeds whatever a Study all session is asking.
 */
export function listPacedDecks(criterion: GradingCriterion, only: DeckRef | null = null): PacedDeck[] {
  const gradedOn = sql<GradingCriterion>`coalesce(${deck.gradingCriterion}, ${DEFAULT_GRADING_CRITERION})`;
  const scope = only
    ? and(eq(myDeck.type, only.type), eq(myDeck.refId, only.id))
    : or(eq(gradedOn, criterion), eq(gradedOn, DEFAULT_GRADING_CRITERION));
  return db
    .select({ id: myDeck.id, type: myDeck.type, refId: myDeck.refId, newCardsPerDay: myDeck.newCardsPerDay })
    .from(myDeck)
    .leftJoin(deck, and(eq(myDeck.type, "created"), eq(deck.id, myDeck.refId)))
    .where(scope)
    .orderBy(asc(myDeck.id))
    .all()
    .map(({ id, type, refId, newCardsPerDay }) => ({ id, deck: { type, id: refId }, newCardsPerDay }));
}

/** Any card of these decks; nothing at all when there are none. */
export function anyDeckMembers(decks: readonly PacedDeck[]) {
  return decks.length ? or(...decks.map((entry) => deckMembers(entry.deck))) : sql`0`;
}

/** How many of each deck's cards had their first review on this track today, by my_deck row. */
export function introducedTodayByDeck(decks: readonly PacedDeck[], criterion: GradingCriterion): Map<number, number> {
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
  return new Map(
    decks.map((entry) => [
      entry.id,
      db.select({ introduced: sql<number>`count(*)`.mapWith(Number) }).from(card).where(and(deckMembers(entry.deck), inArray(card.id, firstToday))).get()!.introduced,
    ]),
  );
}

/**
 * Picks each deck's remaining new cards for today, lowest rank first. The rank
 * holds still all day, so the same cards stay picked as the session goes on.
 */
export function drawNewCards(
  decks: readonly Pick<PacedDeck, "id" | "newCardsPerDay">[],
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
