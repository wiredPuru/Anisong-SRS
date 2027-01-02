import type { AudioFirstStyle } from "~/utils/audioFirst";
import type { AutoRevealSetting } from "~/utils/listenReveal";
import type { GradingCategory, GradingCriterion } from "~/utils/criterionGrading";
import type { DeckScopeType } from "~/utils/scopePick";
import type { SharedSong } from "~/utils/sharedToday";
import type { StudyDay } from "~/utils/studyDay";

/** One entry of My decks. The same deck can be there once for each grading. */
export interface MyDeckRef {
  type: DeckScopeType;
  id: number;
  criterion: GradingCriterion;
}

export interface DueCounts {
  new: number;
  learning: number;
  review: number;
}

export interface MyDeckPlayback {
  randomStart: boolean;
  /** Null until chosen for this deck: Study then uses this browser's own setting. */
  autoReveal: AutoRevealSetting | null;
}

export interface MyDeck extends MyDeckRef, MyDeckPlayback {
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
  /** How Study hides the picture, or null to show it. */
  pictureStyle: AudioFirstStyle | null;
  due: DueCounts;
  /** The same counts split by what is being learned, in the usual order. */
  dueBy: { category: GradingCategory; due: DueCounts }[];
  /** Null while anything is due. */
  day: StudyDay | null;
  /** New things started today, whichever deck they were studied in. */
  startedToday: number;
  /** The ones that are in another of My decks too, and where. */
  sharedToday: SharedSong[];
}

export function useMyDecks() {
  return useFetch<{ decks: MyDeck[]; all: DueCounts; allDay: StudyDay | null }>("/api/my-decks", { key: "my-decks" });
}

/** Without a criterion the deck joins with the grading it starts on, normally the anime title. */
export function addToMyDecks({ type, id, criterion }: Omit<MyDeckRef, "criterion"> & Partial<MyDeckRef>) {
  return $fetch("/api/my-decks", { method: "POST", body: { type, id, criterion } });
}

export function setMyDeckGrading({ type, id, criterion }: MyDeckRef, newCriterion: GradingCriterion) {
  return $fetch("/api/my-decks", { method: "PATCH", body: { type, id, criterion, newCriterion } });
}

/** "resume" picks up the deck's earlier own progress, "copy" starts from the shared one, "fresh" from nothing. */
export type MyDeckSchedule = "shared" | "resume" | "copy" | "fresh";

export function setMyDeckSchedule({ type, id, criterion }: MyDeckRef, schedule: MyDeckSchedule) {
  return $fetch("/api/my-decks", { method: "PATCH", body: { type, id, criterion, schedule } });
}

export function setMyDeckPicture({ type, id, criterion }: MyDeckRef, pictureStyle: AudioFirstStyle | null) {
  return $fetch("/api/my-decks", { method: "PATCH", body: { type, id, criterion, pictureStyle } });
}

/** One setting at a time. */
export function setMyDeckPlayback({ type, id, criterion }: MyDeckRef, change: Partial<MyDeckPlayback>) {
  return $fetch("/api/my-decks", { method: "PATCH", body: { type, id, criterion, ...change } });
}

export function removeFromMyDecks({ type, id, criterion }: MyDeckRef) {
  return $fetch("/api/my-decks", { method: "DELETE", body: { type, id, criterion } });
}

/** The session for one entry: its track says which grading of the deck this is. */
export function studyLink({ type, id, criterion }: MyDeckRef, themes?: "OP" | "ED") {
  return { path: "/study", query: { type, id, track: criterion, ...(themes ? { themes } : {}) } };
}
