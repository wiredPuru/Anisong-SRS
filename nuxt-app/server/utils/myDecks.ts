import { and, asc, count, eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, card, deck, myDeck } from "../db/schema.ts";
import { animeCoverUrl } from "./animeCoverSql.ts";
import { AUDIO_FIRST_STYLES, isAudioFirstStyle, type AudioFirstStyle } from "./cardAudioFirst.ts";
import { getDueCounts, getDueCountsByCategory, getOwnDueCounts, type DueCounts, type StudyScope } from "./cards.ts";
import { deckImageUrl } from "./deckImageStore.ts";
import { DEFAULT_GRADING_CRITERION, parseGradingCriterion, type GradingCategory, type GradingCriterion } from "./gradingCriterion.ts";
import { deckMembers, type DeckRef } from "./newCards.ts";

export const DEFAULT_NEW_CARDS_PER_DAY = 5;
export const MAX_NEW_CARDS_PER_DAY = 999;

/** One entry of My decks. The same deck can be there once for each grading. */
export interface MyDeckRef extends DeckRef {
  criterion: GradingCriterion;
}

export interface MyDeck extends MyDeckRef {
  label: string;
  coverImageUrl: string | null;
  cardCount: number;
  newCardsPerDay: number;
  /** How Study hides the picture, or null to show it. */
  pictureStyle: AudioFirstStyle | null;
  due: DueCounts;
  /** The same counts for each thing it learns. */
  dueBy: { category: GradingCategory; due: DueCounts }[];
}

export interface MyDecksOverview {
  decks: MyDeck[];
  /** What Study all serves: the anime titles of the decks that learn them, a card in two of them counted once. */
  all: DueCounts;
}

const isDeck = ({ type, id }: DeckRef) => and(eq(myDeck.type, type), eq(myDeck.refId, id));
const isEntry = (ref: MyDeckRef) => and(isDeck(ref), eq(myDeck.gradingCriterion, ref.criterion));

/** Name, picture and starting grading of a deck; undefined when it does not exist. */
function describeDeck({ type, id }: DeckRef): (Pick<MyDeck, "label" | "coverImageUrl"> & { startsOn: GradingCriterion }) | undefined {
  if (type === "artist") {
    const row = db.select({ label: artist.name }).from(artist).where(eq(artist.id, id)).get();
    return row && { ...row, coverImageUrl: null, startsOn: DEFAULT_GRADING_CRITERION };
  }
  if (type === "anime") {
    const row = db.select({ label: anime.titleEnglish, coverImageUrl: animeCoverUrl }).from(anime).where(eq(anime.id, id)).get();
    return row && { ...row, startsOn: DEFAULT_GRADING_CRITERION };
  }
  const row = db.select({ label: deck.name, imagePath: deck.imagePath, startsOn: deck.gradingCriterion }).from(deck).where(eq(deck.id, id)).get();
  return row && { label: row.label, coverImageUrl: deckImageUrl(id, row.imagePath), startsOn: row.startsOn };
}

const sumCounts = (counts: readonly DueCounts[]): DueCounts => ({
  new: counts.reduce((total, entry) => total + entry.new, 0),
  learning: counts.reduce((total, entry) => total + entry.learning, 0),
  review: counts.reduce((total, entry) => total + entry.review, 0),
});

export function listMyDecks(): MyDecksOverview {
  const decks = db
    .select()
    .from(myDeck)
    .orderBy(asc(myDeck.id))
    .all()
    .flatMap(({ type, refId, gradingCriterion: criterion, newCardsPerDay, pictureStyle }): MyDeck[] => {
      const ref = { type, id: refId };
      const described = describeDeck(ref);
      if (!described) return [];
      const cardCount = db.select({ count: count(card.id) }).from(card).where(deckMembers(ref)).get()!.count;
      const { label, coverImageUrl } = described;
      const dueBy = getDueCountsByCategory(ref, criterion);
      return [{ ...ref, criterion, label, coverImageUrl, cardCount, newCardsPerDay, pictureStyle, due: sumCounts(dueBy.map((entry) => entry.due)), dueBy }];
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  return { decks, all: getDueCounts({ type: "all" }) };
}

/** Everything due for Home, across every deck and all each one learns. */
export function myDecksDue(): { decks: number; due: number; new: number } {
  const due = getOwnDueCounts();
  return { decks: db.select({ count: count(myDeck.id) }).from(myDeck).get()!.count, due: due.new + due.learning + due.review, new: due.new };
}

/** Every grading this deck is in My decks with, oldest first. */
export function getMyDeckEntries(ref: DeckRef): { criterion: GradingCriterion; newCardsPerDay: number }[] {
  return db
    .select({ criterion: myDeck.gradingCriterion, newCardsPerDay: myDeck.newCardsPerDay })
    .from(myDeck)
    .where(isDeck(ref))
    .orderBy(asc(myDeck.id))
    .all();
}

export function isInMyDecks(ref: MyDeckRef): boolean {
  return db.select({ id: myDeck.id }).from(myDeck).where(isEntry(ref)).get() !== undefined;
}

/** What a session grades: the grading asked for, else the deck's first one in My decks, else the one it would start with. */
export function resolveStudyCriterion(scope: StudyScope, asked: GradingCriterion | null): GradingCriterion {
  if (asked) return asked;
  if (scope.type === "all") return DEFAULT_GRADING_CRITERION;
  return getMyDeckEntries(scope)[0]?.criterion ?? describeDeck(scope)?.startsOn ?? DEFAULT_GRADING_CRITERION;
}

/** False when there is no such deck. Adding one that is already there with that grading keeps its number. */
export function addMyDeck(ref: DeckRef, criterion?: GradingCriterion): boolean {
  const described = describeDeck(ref);
  if (!described) return false;
  db.insert(myDeck)
    .values({ type: ref.type, refId: ref.id, gradingCriterion: criterion ?? described.startsOn, newCardsPerDay: DEFAULT_NEW_CARDS_PER_DAY })
    .onConflictDoNothing()
    .run();
  return true;
}

export function setMyDeckNewCards(ref: MyDeckRef, newCardsPerDay: number): boolean {
  return db.update(myDeck).set({ newCardsPerDay }).where(isEntry(ref)).run().changes > 0;
}

export function setMyDeckPicture(ref: MyDeckRef, pictureStyle: AudioFirstStyle | null): boolean {
  return db.update(myDeck).set({ pictureStyle }).where(isEntry(ref)).run().changes > 0;
}

export function getMyDeckPicture(ref: MyDeckRef): AudioFirstStyle | null {
  return db.select({ pictureStyle: myDeck.pictureStyle }).from(myDeck).where(isEntry(ref)).get()?.pictureStyle ?? null;
}

/** Progress stays with each grading, so changing back later picks up where it was. */
export function setMyDeckCriterion(ref: MyDeckRef, next: GradingCriterion): "saved" | "missing" | "taken" {
  if (!isInMyDecks(ref)) return "missing";
  if (next === ref.criterion) return "saved";
  if (isInMyDecks({ ...ref, criterion: next })) return "taken";
  db.update(myDeck).set({ gradingCriterion: next }).where(isEntry(ref)).run();
  return "saved";
}

/** Only takes it out of Study; its cards and their progress stay. */
export function removeMyDeck(ref: MyDeckRef): boolean {
  return db.delete(myDeck).where(isEntry(ref)).run().changes > 0;
}

const CRITERION_ERROR = "criterion must be a valid grading criterion, such as 'title' or 'title+artist'";

export function parseDeckRef(body: unknown): DeckRef | { error: string } {
  const { type, id } = (typeof body === "object" && body !== null ? body : {}) as { type?: unknown; id?: unknown };
  if (type !== "artist" && type !== "anime" && type !== "created") return { error: "type must be 'artist', 'anime', or 'created'" };
  if (typeof id !== "number" || !Number.isInteger(id) || id < 1) return { error: "id must be a positive whole number" };
  return { type, id };
}

/** Names one entry, so the grading is required: leaving it out could change the wrong version of a deck. */
export function parseMyDeckRef(body: unknown): MyDeckRef | { error: string } {
  const ref = parseDeckRef(body);
  if ("error" in ref) return ref;
  const criterion = parseGradingCriterion((body as { criterion?: unknown }).criterion);
  return criterion ? { ...ref, criterion } : { error: CRITERION_ERROR };
}

export type MyDeckChange = { newCardsPerDay: number } | { newCriterion: GradingCriterion } | { pictureStyle: AudioFirstStyle | null };

/** PATCH /api/my-decks changes one thing at a time: the daily number, the grading or the picture. */
export function parseMyDeckChange(body: { newCardsPerDay?: unknown; newCriterion?: unknown; pictureStyle?: unknown }): MyDeckChange | { error: string } {
  if (body.newCriterion !== undefined) {
    const newCriterion = parseGradingCriterion(body.newCriterion);
    return newCriterion ? { newCriterion } : { error: CRITERION_ERROR };
  }
  if (body.pictureStyle !== undefined) {
    if (body.pictureStyle === null || isAudioFirstStyle(body.pictureStyle)) return { pictureStyle: body.pictureStyle };
    return { error: `pictureStyle must be null or one of ${AUDIO_FIRST_STYLES.join(", ")}` };
  }
  const newCardsPerDay = parseNewCardsPerDay(body.newCardsPerDay);
  return typeof newCardsPerDay === "number" ? { newCardsPerDay } : newCardsPerDay;
}

export function parseNewCardsPerDay(value: unknown): number | { error: string } {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_NEW_CARDS_PER_DAY) return value;
  return { error: `New cards per day must be a whole number from 0 to ${MAX_NEW_CARDS_PER_DAY}.` };
}
