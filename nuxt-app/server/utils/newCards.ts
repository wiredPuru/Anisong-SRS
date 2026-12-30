import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "../db/client.ts";
import { card, cardTrack, deckCard, deckTrack, myDeck, reviewLog, song } from "../db/schema.ts";
import { studyDayStart } from "./dayStart.ts";
import { trackBoxExpr, trackStreakExpr, type ScheduleKey } from "./cardTrack.ts";
import { criterionCategories, isTitleCriterion, type GradingCategory, type GradingCriterion } from "./gradingCriterion.ts";

export interface DeckRef {
  type: "artist" | "anime" | "created";
  id: number;
}

/** A deck in My decks; `id` is its my_deck row. */
export interface PacedDeck {
  id: number;
  deck: DeckRef;
  newCardsPerDay: number;
  /** Its own schedule, or null when it shares progress with the other decks. */
  schedule: ScheduleKey;
}

export const scheduleKey = ({ type, id }: DeckRef) => `${type}:${id}`;

/** What one entry of My decks brings to a session. */
export interface DeckFeed extends PacedDeck {
  /** The categories this session takes from it. */
  serves: GradingCategory[];
  /** The categories its daily number is spread over, which can be more than the session asks. */
  draws: GradingCategory[];
}

// Never reviewed on this track. Box and streak count too: clearing the stats
// history empties ReviewLog, and a card already in progress must not turn back
// into a new one and disappear behind a deck's daily number. A deck with its own
// schedule needs neither: a card is new to it until it has a row there.
export function isNewCondition(criterion: GradingCriterion, schedule: ScheduleKey = null) {
  if (schedule) {
    const started = db.select({ id: deckTrack.cardId }).from(deckTrack).where(and(eq(deckTrack.schedule, schedule), eq(deckTrack.criterion, criterion)));
    return sql`${sql.identifier("card")}.${sql.identifier("id")} not in ${started}`;
  }
  const reviewed = db.select({ id: reviewLog.cardId }).from(reviewLog).where(and(eq(reviewLog.criterion, criterion), isNull(reviewLog.schedule)));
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

type MyDeckRow = typeof myDeck.$inferSelect;

const toFeed = ({ id, type, refId, newCardsPerDay, ownSchedule }: MyDeckRow, serves: GradingCategory[], draws: GradingCategory[]): DeckFeed => ({
  id,
  deck: { type, id: refId },
  newCardsPerDay,
  schedule: ownSchedule ? scheduleKey({ type, id: refId }) : null,
  serves,
  draws,
});

/**
 * The entries behind a session. One deck, `only`, answers for itself and must be
 * in My decks with this very grading. Study all takes each asked category from
 * every deck that learns it, and a deck graded on the anime title also lends its
 * cards to a category it does not learn, unless another version of it does.
 * A deck with its own schedule stays out of Study all: a card asked once there
 * could only follow one of the two.
 */
export function listFeeds(criterion: GradingCriterion, only: DeckRef | null = null): DeckFeed[] {
  const asked = criterionCategories(criterion);
  if (only) {
    const isEntry = and(eq(myDeck.type, only.type), eq(myDeck.refId, only.id), eq(myDeck.gradingCriterion, criterion));
    return db.select().from(myDeck).where(isEntry).all().map((row) => toFeed(row, asked, asked));
  }
  const rows = db.select().from(myDeck).where(eq(myDeck.ownSchedule, false)).orderBy(asc(myDeck.id)).all();
  const learned = new Set(rows.flatMap((row) => criterionCategories(row.gradingCriterion).map((category) => `${row.type}:${row.refId}:${category}`)));
  return rows.flatMap((row) => {
    const own = criterionCategories(row.gradingCriterion);
    const lent = own.includes("title") ? asked.filter((category) => !learned.has(`${row.type}:${row.refId}:${category}`)) : [];
    const serves = asked.filter((category) => own.includes(category) || lent.includes(category));
    return serves.length ? [toFeed(row, serves, lent.length ? serves : own)] : [];
  });
}

/** Every entry with all it learns, or just one deck's entries. */
export function listOwnFeeds(only: DeckRef | null = null): DeckFeed[] {
  const scope = only ? and(eq(myDeck.type, only.type), eq(myDeck.refId, only.id)) : undefined;
  return db.select().from(myDeck).where(scope).orderBy(asc(myDeck.id)).all().map((row) => {
    const own = criterionCategories(row.gradingCriterion);
    return toFeed(row, own, own);
  });
}

/** Splits entries by the schedule they follow, since each has its own boxes and due dates. */
export function bySchedule<T extends PacedDeck>(decks: readonly T[]): [ScheduleKey, T[]][] {
  return [...Map.groupBy(decks, (entry) => entry.schedule)];
}

/** Any card of these decks; nothing at all when there are none. */
export function anyDeckMembers(decks: readonly PacedDeck[]) {
  return decks.length ? or(...decks.map((entry) => deckMembers(entry.deck))) : sql`0`;
}

/**
 * Which cards a track's collection health and forecast count. Every card has a
 * title track. Any other track exists for a card once it has a row, and also
 * for every card of a deck in My decks graded on it, so a deck just switched to
 * that grading shows its cards as never reviewed instead of hiding them.
 */
export function trackPopulationCondition(criterion: GradingCriterion) {
  if (isTitleCriterion(criterion)) return undefined;
  const graded = db.select().from(myDeck).where(eq(myDeck.ownSchedule, false)).all().filter((row) => (criterionCategories(row.gradingCriterion) as string[]).includes(criterion));
  const tracked = db.select({ id: cardTrack.cardId }).from(cardTrack).where(eq(cardTrack.criterion, criterion));
  return or(inArray(card.id, tracked), ...graded.map((row) => deckMembers({ type: row.type, id: row.refId })));
}

/** Cards whose first review on this track was today. */
function firstReviewedToday(criterion: GradingCriterion, schedule: ScheduleKey) {
  const startOfToday = Math.floor(studyDayStart().getTime() / 1000);
  if (schedule) {
    // A review of a card with no row yet was logged with the empty due date 0.
    // The row has to be there still: starting the deck over clears it.
    return db
      .selectDistinct({ cardId: reviewLog.cardId })
      .from(reviewLog)
      .innerJoin(deckTrack, and(eq(deckTrack.schedule, schedule), eq(deckTrack.cardId, reviewLog.cardId), eq(deckTrack.criterion, criterion)))
      .where(and(eq(reviewLog.schedule, schedule), eq(reviewLog.criterion, criterion), sql`${reviewLog.nextReviewAtBefore} = 0`, sql`${reviewLog.reviewedAt} >= ${startOfToday}`));
  }
  // A first logged review that started from box 2+ or mid-streak is a card
  // carried over from before the history was cleared, not a new one.
  return db
    .select({ cardId: reviewLog.cardId })
    .from(reviewLog)
    .where(and(eq(reviewLog.criterion, criterion), isNull(reviewLog.schedule)))
    .groupBy(reviewLog.cardId)
    .having(
      sql`min(${reviewLog.reviewedAt}) >= ${startOfToday} and max(case when ${reviewLog.boxBefore} = 1 and coalesce(${reviewLog.streakBefore}, 0) = 0 then 1 else 0 end) = 1`,
    );
}

/** How many of each deck's cards had their first review on this track today, by my_deck row. */
export function introducedTodayByDeck(decks: readonly PacedDeck[], criterion: GradingCriterion): Map<number, number> {
  return new Map(
    decks.map((entry) => [
      entry.id,
      db.select({ introduced: sql<number>`count(*)`.mapWith(Number) }).from(card).where(and(deckMembers(entry.deck), inArray(card.id, firstReviewedToday(criterion, entry.schedule)))).get()!.introduced,
    ]),
  );
}

/** The cards behind introducedTodayByDeck's numbers, for decks on one schedule. */
export function listIntroducedToday(decks: readonly PacedDeck[], criterion: GradingCriterion, schedule: ScheduleKey): Map<number, number[]> {
  const firstToday = db.select({ id: card.id }).from(card).where(inArray(card.id, firstReviewedToday(criterion, schedule))).all().map((row) => row.id);
  if (!firstToday.length) return new Map();
  return new Map(
    decks.map((entry) => [entry.id, db.select({ id: card.id }).from(card).where(and(deckMembers(entry.deck), inArray(card.id, firstToday))).all().map((row) => row.id)]),
  );
}

/** Each entry's new cards so far today, across everything its daily number is spread over. */
export function introducedTodayByFeed(feeds: readonly DeckFeed[]): Map<number, number> {
  const totals = new Map<number, number>();
  for (const category of new Set(feeds.flatMap((feed) => feed.draws))) {
    const drawing = feeds.filter((feed) => feed.draws.includes(category));
    for (const [id, introduced] of introducedTodayByDeck(drawing, category)) totals.set(id, (totals.get(id) ?? 0) + introduced);
  }
  return totals;
}

/**
 * Picks each deck's remaining new cards for today, lowest rank first. The rank
 * holds still all day, so the same cards stay picked as the session goes on. A
 * card with several things to learn keeps them together, in the order given.
 */
export function drawNewCards<T extends { deckId: number; cardId: number }>(
  decks: readonly Pick<PacedDeck, "id" | "newCardsPerDay">[],
  introduced: ReadonlyMap<number, number>,
  candidates: readonly T[],
  rank: (cardId: number) => number,
): T[] {
  const byDeck = Map.groupBy(candidates, (candidate) => candidate.deckId);
  const picked: T[] = [];
  for (const { id, newCardsPerDay } of decks) {
    const left = Math.max(newCardsPerDay - (introduced.get(id) ?? 0), 0);
    const ranked = [...(byDeck.get(id) ?? [])].sort((a, b) => rank(a.cardId) - rank(b.cardId) || a.cardId - b.cardId);
    picked.push(...ranked.slice(0, left));
  }
  return picked;
}
