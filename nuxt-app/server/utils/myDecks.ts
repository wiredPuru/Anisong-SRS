import { and, asc, count, eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, card, deck, myDeck } from "../db/schema.ts";
import { animeCoverUrl } from "./animeCoverSql.ts";
import { AUDIO_FIRST_STYLES, isAudioFirstStyle, type AudioFirstStyle } from "./cardAudioFirst.ts";
import { getDueCounts, getDueCountsByCategory, getOwnDueCounts, type DueCounts, type StudyScope } from "./cards.ts";
import { deckImageUrl } from "./deckImageStore.ts";
import { DEFAULT_GRADING_CRITERION, parseGradingCriterion, type GradingCategory, type GradingCriterion } from "./gradingCriterion.ts";
import { deckMembers, listOwnFeeds, type DeckRef } from "./newCards.ts";
import { hasOwnProgress, partsInUse, isScheduleChoice, SCHEDULE_CHOICES, type ScheduleChoice } from "./deckSchedule.ts";
import { getStartedToday, type SharedSong } from "./sharedToday.ts";
import { getStudyDay, type StudyDay } from "./studyDay.ts";

export const DEFAULT_NEW_CARDS_PER_DAY = 5;
export const MAX_NEW_CARDS_PER_DAY = 999;

/** One entry of My decks. The same deck can be there once for each grading. */
export interface MyDeckRef extends DeckRef {
  criterion: GradingCriterion;
}

export interface AutoRevealSetting {
  mode: "off" | "info" | "both";
  seconds: number;
}

/** How Study plays one version of a deck. */
export interface MyDeckOptions {
  /** How the picture is hidden, or null to show it. */
  pictureStyle: AudioFirstStyle | null;
  randomStart: boolean;
  /** Null until chosen for this deck: Study then uses the browser's own setting. */
  autoReveal: AutoRevealSetting | null;
}

export const NO_DECK_OPTIONS: MyDeckOptions = { pictureStyle: null, randomStart: false, autoReveal: null };

export interface MyDeck extends MyDeckRef, MyDeckOptions {
  label: string;
  coverImageUrl: string | null;
  cardCount: number;
  newCardsPerDay: number;
  /** Keeps its own progress instead of sharing it with the other decks. */
  ownSchedule: boolean;
  /** Has progress of its own to go back to while it shares. */
  hasOwnProgress: boolean;
  /** The parts another version of this deck keeps on its own schedule too, so they are never started over. */
  partsInUse: GradingCategory[];
  due: DueCounts;
  /** The same counts for each thing it learns. */
  dueBy: { category: GradingCategory; due: DueCounts }[];
  /** Null while anything is due. */
  day: StudyDay | null;
  /** New things started today, whichever deck they were studied in. */
  startedToday: number;
  /** The ones that are in another of My decks too, and where. */
  sharedToday: (Omit<SharedSong, "alsoIn"> & { alsoIn: { label: string; criterion: GradingCriterion }[] })[];
}

export interface MyDecksOverview {
  decks: MyDeck[];
  /** What Study all serves: the anime titles of the decks that learn them, a card in two of them counted once. */
  all: DueCounts;
  allDay: StudyDay | null;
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
  const rows = db.select().from(myDeck).orderBy(asc(myDeck.id)).all();
  const started = getStartedToday(listOwnFeeds());
  const nameEntry = (id: number) => {
    const { type, refId, gradingCriterion: criterion } = rows.find((row) => row.id === id)!;
    return { label: describeDeck({ type, id: refId })?.label ?? "", criterion };
  };
  const decks = rows
    .flatMap(({ id: entryId, type, refId, gradingCriterion: criterion, newCardsPerDay, pictureStyle, randomStart, autoReveal, ownSchedule }): MyDeck[] => {
      const ref = { type, id: refId };
      const described = describeDeck(ref);
      if (!described) return [];
      const cardCount = db.select({ count: count(card.id) }).from(card).where(deckMembers(ref)).get()!.count;
      const { label, coverImageUrl } = described;
      const dueBy = getDueCountsByCategory(ref, criterion);
      const today = started.get(entryId)!;
      const sharedToday = today.shared.map((row) => ({ ...row, alsoIn: row.alsoIn.map(nameEntry) }));
      return [{ ...ref, criterion, label, coverImageUrl, cardCount, newCardsPerDay, ownSchedule, hasOwnProgress: hasOwnProgress(ref, criterion), partsInUse: partsInUse(ref, criterion), pictureStyle, randomStart, autoReveal, due: sumCounts(dueBy.map((entry) => entry.due)), dueBy, day: getStudyDay(ref, criterion), startedToday: today.started, sharedToday }];
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  return { decks, all: getDueCounts({ type: "all" }), allDay: getStudyDay({ type: "all" }, DEFAULT_GRADING_CRITERION) };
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

export function setMyDeckOptions(ref: MyDeckRef, change: Partial<MyDeckOptions>): boolean {
  return db.update(myDeck).set(change).where(isEntry(ref)).run().changes > 0;
}

export function getMyDeckOptions(ref: MyDeckRef): MyDeckOptions {
  const options = { pictureStyle: myDeck.pictureStyle, randomStart: myDeck.randomStart, autoReveal: myDeck.autoReveal };
  return db.select(options).from(myDeck).where(isEntry(ref)).get() ?? NO_DECK_OPTIONS;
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

export type MyDeckChange = { schedule: ScheduleChoice } | { newCardsPerDay: number } | { newCriterion: GradingCriterion } | { options: Partial<MyDeckOptions> };

function parseAutoReveal(value: unknown): AutoRevealSetting | null {
  const { mode, seconds } = (value ?? {}) as { mode?: unknown; seconds?: unknown };
  if (mode !== "off" && mode !== "info" && mode !== "both") return null;
  return typeof seconds === "number" && Number.isInteger(seconds) && seconds >= 1 && seconds <= 30 ? { mode, seconds } : null;
}

/** PATCH /api/my-decks changes one thing at a time: the daily number, the grading, the schedule or how it plays. */
export function parseMyDeckChange(body: Partial<Record<"newCardsPerDay" | "newCriterion" | "schedule" | keyof MyDeckOptions, unknown>>): MyDeckChange | { error: string } {
  if (body.newCriterion !== undefined) {
    const newCriterion = parseGradingCriterion(body.newCriterion);
    return newCriterion ? { newCriterion } : { error: CRITERION_ERROR };
  }
  if (body.schedule !== undefined) {
    return isScheduleChoice(body.schedule) ? { schedule: body.schedule } : { error: `schedule must be one of ${SCHEDULE_CHOICES.join(", ")}` };
  }
  if (body.pictureStyle !== undefined) {
    if (body.pictureStyle === null || isAudioFirstStyle(body.pictureStyle)) return { options: { pictureStyle: body.pictureStyle } };
    return { error: `pictureStyle must be null or one of ${AUDIO_FIRST_STYLES.join(", ")}` };
  }
  if (body.randomStart !== undefined) {
    return typeof body.randomStart === "boolean" ? { options: { randomStart: body.randomStart } } : { error: "randomStart must be true or false" };
  }
  if (body.autoReveal !== undefined) {
    const autoReveal = parseAutoReveal(body.autoReveal);
    return autoReveal ? { options: { autoReveal } } : { error: "autoReveal needs a mode ('off', 'info' or 'both') and 1 to 30 seconds" };
  }
  const newCardsPerDay = parseNewCardsPerDay(body.newCardsPerDay);
  return typeof newCardsPerDay === "number" ? { newCardsPerDay } : newCardsPerDay;
}

export function parseNewCardsPerDay(value: unknown): number | { error: string } {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_NEW_CARDS_PER_DAY) return value;
  return { error: `New cards per day must be a whole number from 0 to ${MAX_NEW_CARDS_PER_DAY}.` };
}
