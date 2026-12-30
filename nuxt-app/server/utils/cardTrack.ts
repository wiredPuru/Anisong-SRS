import { and, eq, getTableName, lt, lte, sql } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { db } from "../db/client.ts";
import { card, cardTrack, deckTrack } from "../db/schema.ts";
import { isTitleCriterion, type GradingCriterion } from "./gradingCriterion.ts";

// A card with no row for the criterion being studied is new and immediately
// due: knowing an anime's title says nothing about knowing its song, so a
// track starts fresh instead of inheriting the title track's progress.
const NEW_TRACK = { box: 1, streak: 0 } as const;
const ALWAYS_DUE_SECONDS = 0;

export interface TrackState {
  box: number;
  streak: number;
}

// Correlated subqueries rather than a join, following the precedent scopeFilter
// set in cards.ts: every due query already carries its own join list, and
// adding a conditional left join to each of them would mean restructuring all
// of them for a criterion that is "title" almost every time.
//
// Every reference is written table-qualified by hand. Inside this subquery
// drizzle renders a bare column object unqualified, which would have produced
// `where "card_id" = "id"` - and since card_track has an `id` column of its
// own, that compares card_track.card_id to card_track.id rather than to the
// outer card row. Silently wrong, not a syntax error.
function qualified(column: AnySQLiteColumn) {
  return sql`${sql.identifier(getTableName(column.table))}.${sql.identifier(column.name)}`;
}

/** A deck's own schedule, such as "artist:4"; null is the one all other decks share. */
export type ScheduleKey = string | null;

function deckColumn(schedule: string, criterion: GradingCriterion, column: AnySQLiteColumn, fallback: number) {
  return sql`coalesce((select ${qualified(column)} from ${deckTrack} where ${qualified(deckTrack.schedule)} = ${schedule} and ${qualified(deckTrack.cardId)} = ${qualified(card.id)} and ${qualified(deckTrack.criterion)} = ${criterion}), ${fallback})`;
}

function trackColumn(criterion: GradingCriterion, column: AnySQLiteColumn, fallback: number) {
  return sql`coalesce((select ${qualified(column)} from ${cardTrack} where ${qualified(cardTrack.cardId)} = ${qualified(card.id)} and ${qualified(cardTrack.criterion)} = ${criterion}), ${fallback})`;
}

export function trackBoxExpr(criterion: GradingCriterion, schedule: ScheduleKey = null) {
  if (schedule) return deckColumn(schedule, criterion, deckTrack.box, NEW_TRACK.box).mapWith(Number);
  if (isTitleCriterion(criterion)) return card.box;
  return trackColumn(criterion, cardTrack.box, NEW_TRACK.box).mapWith(Number);
}

export function trackStreakExpr(criterion: GradingCriterion, schedule: ScheduleKey = null) {
  if (schedule) return deckColumn(schedule, criterion, deckTrack.streak, NEW_TRACK.streak).mapWith(Number);
  if (isTitleCriterion(criterion)) return card.streak;
  return trackColumn(criterion, cardTrack.streak, NEW_TRACK.streak).mapWith(Number);
}

// mapWith(card.nextReviewAt) reuses the column's own timestamp mapper, so a
// selected track date comes back as a Date like card.nextReviewAt does rather
// than as the raw unix seconds better-sqlite3 hands back.
export function trackNextReviewAtExpr(criterion: GradingCriterion, schedule: ScheduleKey = null) {
  if (schedule) return deckColumn(schedule, criterion, deckTrack.nextReviewAt, ALWAYS_DUE_SECONDS).mapWith(card.nextReviewAt);
  if (isTitleCriterion(criterion)) return card.nextReviewAt;
  return trackColumn(criterion, cardTrack.nextReviewAt, ALWAYS_DUE_SECONDS).mapWith(card.nextReviewAt);
}

// The comparison lives here rather than at the call sites because a raw SQL
// expression carries no timestamp mapper, so the Date has to be converted to
// unix seconds explicitly on the way in.
export function trackDueCondition(criterion: GradingCriterion, now: Date = new Date(), schedule: ScheduleKey = null) {
  if (isTitleCriterion(criterion) && !schedule) return lte(card.nextReviewAt, now);
  return sql`${trackNextReviewAtExpr(criterion, schedule)} <= ${Math.floor(now.getTime() / 1000)}`;
}

// Strictly before, for a forecast window's exclusive end; same seconds
// conversion as trackDueCondition above.
export function trackDueBeforeCondition(criterion: GradingCriterion, before: Date, schedule: ScheduleKey = null) {
  if (isTitleCriterion(criterion) && !schedule) return lt(card.nextReviewAt, before);
  return sql`${trackNextReviewAtExpr(criterion, schedule)} < ${Math.floor(before.getTime() / 1000)}`;
}

export type StoredTrackState = TrackState & { nextReviewAt: Date };

const isDeckTrack = (schedule: string, cardId: number, criterion: GradingCriterion) =>
  and(eq(deckTrack.schedule, schedule), eq(deckTrack.cardId, cardId), eq(deckTrack.criterion, criterion));

/** What a track with no row yet reads as; its due date tells it apart from every stored one. */
export const isUnstartedAt = (nextReviewAt: Date) => nextReviewAt.getTime() === ALWAYS_DUE_SECONDS * 1000;

export function readTrackState(cardId: number, criterion: GradingCriterion, schedule: ScheduleKey = null): StoredTrackState | undefined {
  if (schedule) {
    const own = db
      .select({ box: deckTrack.box, streak: deckTrack.streak, nextReviewAt: deckTrack.nextReviewAt })
      .from(deckTrack)
      .where(isDeckTrack(schedule, cardId, criterion))
      .get();
    return own ?? unstartedTrack(cardId);
  }
  if (isTitleCriterion(criterion)) {
    return db
      .select({ box: card.box, streak: card.streak, nextReviewAt: card.nextReviewAt })
      .from(card)
      .where(eq(card.id, cardId))
      .get();
  }

  const existing = db
    .select({ box: cardTrack.box, streak: cardTrack.streak, nextReviewAt: cardTrack.nextReviewAt })
    .from(cardTrack)
    .where(and(eq(cardTrack.cardId, cardId), eq(cardTrack.criterion, criterion)))
    .get();

  // Undefined means the card itself is gone, which the caller reports as a 404.
  // A missing track row on a card that does exist is a new track, not a miss.
  return existing ?? unstartedTrack(cardId);
}

function unstartedTrack(cardId: number): StoredTrackState | undefined {
  const cardExists = db.select({ id: card.id }).from(card).where(eq(card.id, cardId)).get();
  return cardExists ? { ...NEW_TRACK, nextReviewAt: new Date(ALWAYS_DUE_SECONDS * 1000) } : undefined;
}

export function deleteDeckTrack(cardId: number, criterion: GradingCriterion, schedule: string): void {
  db.delete(deckTrack).where(isDeckTrack(schedule, cardId, criterion)).run();
}

export function writeTrackState(cardId: number, criterion: GradingCriterion, state: StoredTrackState, schedule: ScheduleKey = null): void {
  if (schedule) {
    db.insert(deckTrack)
      .values({ schedule, cardId, criterion, ...state })
      .onConflictDoUpdate({ target: [deckTrack.schedule, deckTrack.cardId, deckTrack.criterion], set: state })
      .run();
    return;
  }
  if (isTitleCriterion(criterion)) {
    db.update(card).set(state).where(eq(card.id, cardId)).run();
    return;
  }

  db.insert(cardTrack)
    .values({ cardId, criterion, ...state })
    .onConflictDoUpdate({ target: [cardTrack.cardId, cardTrack.criterion], set: state })
    .run();
}
