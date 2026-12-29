import type { AudioFirstStyle } from "~/utils/audioFirst";
import type { AutoRevealSetting } from "~/utils/listenReveal";
import type { GradingCategory, GradingCriterion } from "~/utils/criterionGrading";
import type { DeckScopeType } from "~/utils/scopePick";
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
  /** How Study hides the picture, or null to show it. */
  pictureStyle: AudioFirstStyle | null;
  due: DueCounts;
  /** The same counts split by what is being learned, in the usual order. */
  dueBy: { category: GradingCategory; due: DueCounts }[];
  /** Null while anything is due. */
  day: StudyDay | null;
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
