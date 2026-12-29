import { and, asc, count, eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, card, deck, myDeck } from "../db/schema.ts";
import { animeCoverUrl } from "./animeCoverSql.ts";
import { getDueCounts, type DueCounts } from "./cards.ts";
import { deckImageUrl } from "./deckImageStore.ts";
import { DEFAULT_GRADING_CRITERION, type GradingCriterion } from "./gradingCriterion.ts";
import { deckMembers, type DeckRef } from "./newCards.ts";

export const DEFAULT_NEW_CARDS_PER_DAY = 5;
export const MAX_NEW_CARDS_PER_DAY = 999;

export interface MyDeck extends DeckRef {
  label: string;
  coverImageUrl: string | null;
  criterion: GradingCriterion;
  cardCount: number;
  newCardsPerDay: number;
  due: DueCounts;
}

export interface MyDecksOverview {
  decks: MyDeck[];
  /** What Study all serves: the decks graded on the anime title, a card in two of them counted once. */
  all: DueCounts;
}

const isDeck = ({ type, id }: DeckRef) => and(eq(myDeck.type, type), eq(myDeck.refId, id));

/** Name, picture and grading of a deck; undefined when it does not exist. */
function describeDeck({ type, id }: DeckRef): Pick<MyDeck, "label" | "coverImageUrl" | "criterion"> | undefined {
  if (type === "artist") {
    const row = db.select({ label: artist.name }).from(artist).where(eq(artist.id, id)).get();
    return row && { ...row, coverImageUrl: null, criterion: DEFAULT_GRADING_CRITERION };
  }
  if (type === "anime") {
    const row = db.select({ label: anime.titleEnglish, coverImageUrl: animeCoverUrl }).from(anime).where(eq(anime.id, id)).get();
    return row && { ...row, criterion: DEFAULT_GRADING_CRITERION };
  }
  const row = db.select({ label: deck.name, imagePath: deck.imagePath, criterion: deck.gradingCriterion }).from(deck).where(eq(deck.id, id)).get();
  return row && { label: row.label, coverImageUrl: deckImageUrl(id, row.imagePath), criterion: row.criterion };
}

export function listMyDecks(): MyDecksOverview {
  const decks = db
    .select()
    .from(myDeck)
    .orderBy(asc(myDeck.id))
    .all()
    .flatMap(({ type, refId, newCardsPerDay }): MyDeck[] => {
      const ref = { type, id: refId };
      const described = describeDeck(ref);
      if (!described) return [];
      const cardCount = db.select({ count: count(card.id) }).from(card).where(deckMembers(ref)).get()!.count;
      return [{ ...ref, ...described, cardCount, newCardsPerDay, due: getDueCounts(ref, described.criterion) }];
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  return { decks, all: getDueCounts({ type: "all" }) };
}

/** Everything due for Home: Study all, plus the decks with a grading of their own. */
export function myDecksDue(): { decks: number; due: number; new: number } {
  const { decks, all } = listMyDecks();
  const counts = [all, ...decks.filter((entry) => entry.criterion !== DEFAULT_GRADING_CRITERION).map((entry) => entry.due)];
  return {
    decks: decks.length,
    due: counts.reduce((total, entry) => total + entry.new + entry.learning + entry.review, 0),
    new: counts.reduce((total, entry) => total + entry.new, 0),
  };
}

export function getMyDeck(ref: DeckRef): { newCardsPerDay: number } | undefined {
  return db.select({ newCardsPerDay: myDeck.newCardsPerDay }).from(myDeck).where(isDeck(ref)).get();
}

/** False when there is no such deck. Adding one that is already there keeps its number. */
export function addMyDeck(ref: DeckRef): boolean {
  if (!describeDeck(ref)) return false;
  db.insert(myDeck).values({ type: ref.type, refId: ref.id, newCardsPerDay: DEFAULT_NEW_CARDS_PER_DAY }).onConflictDoNothing().run();
  return true;
}

export function setMyDeckNewCards(ref: DeckRef, newCardsPerDay: number): boolean {
  return db.update(myDeck).set({ newCardsPerDay }).where(isDeck(ref)).run().changes > 0;
}

/** Only takes it out of Study; its cards and their progress stay. */
export function removeMyDeck(ref: DeckRef): boolean {
  return db.delete(myDeck).where(isDeck(ref)).run().changes > 0;
}

export function parseDeckRef(body: unknown): DeckRef | { error: string } {
  const { type, id } = (typeof body === "object" && body !== null ? body : {}) as { type?: unknown; id?: unknown };
  if (type !== "artist" && type !== "anime" && type !== "created") return { error: "type must be 'artist', 'anime', or 'created'" };
  if (typeof id !== "number" || !Number.isInteger(id) || id < 1) return { error: "id must be a positive whole number" };
  return { type, id };
}

export function parseNewCardsPerDay(value: unknown): number | { error: string } {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_NEW_CARDS_PER_DAY) return value;
  return { error: `New cards per day must be a whole number from 0 to ${MAX_NEW_CARDS_PER_DAY}.` };
}
