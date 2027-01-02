import { and, eq, inArray, ne, not } from "drizzle-orm";
import { db } from "../db/client.ts";
import { card, deckTrack, myDeck } from "../db/schema.ts";
import { trackBoxExpr, trackNextReviewAtExpr, trackStreakExpr } from "./cardTrack.ts";
import { criterionCategories, type GradingCategory, type GradingCriterion } from "./gradingCriterion.ts";
import { deckMembers, isNewCondition, scheduleKey, type DeckRef } from "./newCards.ts";

/**
 * "shared" follows every other deck. The rest give the deck a schedule of its
 * own: picking up the one it had before, starting from the shared progress, or
 * starting with every card new.
 */
export const SCHEDULE_CHOICES = ["shared", "resume", "copy", "fresh"] as const;
export type ScheduleChoice = (typeof SCHEDULE_CHOICES)[number];

export const isScheduleChoice = (value: unknown): value is ScheduleChoice => (SCHEDULE_CHOICES as readonly unknown[]).includes(value);

const ownRows = (deck: DeckRef, categories: GradingCategory[]) => and(eq(deckTrack.schedule, scheduleKey(deck)), inArray(deckTrack.criterion, categories));

/**
 * The parts of a grading whose own progress another version of the same deck is
 * using. Both versions read the same rows, so starting one over must leave them.
 */
export function partsInUse(deck: DeckRef, criterion: GradingCriterion): GradingCategory[] {
  const others = db
    .select({ criterion: myDeck.gradingCriterion })
    .from(myDeck)
    .where(and(eq(myDeck.type, deck.type), eq(myDeck.refId, deck.id), ne(myDeck.gradingCriterion, criterion), eq(myDeck.ownSchedule, true)))
    .all()
    .flatMap((entry) => criterionCategories(entry.criterion));
  return criterionCategories(criterion).filter((category) => others.includes(category));
}

/** The parts a fresh start may touch. */
function freeParts(deck: DeckRef, criterion: GradingCriterion): GradingCategory[] {
  const inUse = partsInUse(deck, criterion);
  return criterionCategories(criterion).filter((category) => !inUse.includes(category));
}

/** Whether those parts have progress of their own, kept since the deck last had its own schedule. */
export function hasOwnProgress(deck: DeckRef, criterion: GradingCriterion): boolean {
  return db.select({ id: deckTrack.id }).from(deckTrack).where(ownRows(deck, freeParts(deck, criterion))).limit(1).get() !== undefined;
}

/** Everything of the deck already started on the shared schedule, new cards left out. */
function copySharedProgress(deck: DeckRef, categories: GradingCategory[]) {
  const schedule = scheduleKey(deck);
  for (const category of categories) {
    const started = db
      .select({ cardId: card.id, box: trackBoxExpr(category), streak: trackStreakExpr(category), nextReviewAt: trackNextReviewAtExpr(category) })
      .from(card)
      .where(and(deckMembers(deck), not(isNewCondition(category))))
      .all();
    for (const row of started) db.insert(deckTrack).values({ ...row, nextReviewAt: row.nextReviewAt as Date, schedule, criterion: category }).run();
  }
}

/** False when the deck is not in My decks with that grading. The shared progress is only ever read here. */
export function setDeckSchedule(deck: DeckRef, criterion: GradingCriterion, choice: ScheduleChoice): boolean {
  return db.transaction(() => {
    const isEntry = and(eq(myDeck.type, deck.type), eq(myDeck.refId, deck.id), eq(myDeck.gradingCriterion, criterion));
    if (!db.update(myDeck).set({ ownSchedule: choice !== "shared" }).where(isEntry).run().changes) return false;
    if (choice === "shared" || choice === "resume") return true;
    const categories = freeParts(deck, criterion);
    db.delete(deckTrack).where(ownRows(deck, categories)).run();
    if (choice === "copy") copySharedProgress(deck, categories);
    return true;
  });
}
