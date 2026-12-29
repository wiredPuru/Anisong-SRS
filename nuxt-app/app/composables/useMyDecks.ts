import type { GradingCriterion } from "~/utils/criterionGrading";
import type { DeckScopeType } from "~/utils/scopePick";

export interface MyDeckRef {
  type: DeckScopeType;
  id: number;
}

export interface DueCounts {
  new: number;
  learning: number;
  review: number;
}

export interface MyDeck extends MyDeckRef {
  label: string;
  coverImageUrl: string | null;
  criterion: GradingCriterion;
  cardCount: number;
  newCardsPerDay: number;
  due: DueCounts;
}

export function useMyDecks() {
  return useFetch<{ decks: MyDeck[]; all: DueCounts }>("/api/my-decks", { key: "my-decks" });
}

export function addToMyDecks({ type, id }: MyDeckRef) {
  return $fetch("/api/my-decks", { method: "POST", body: { type, id } });
}

export function removeFromMyDecks({ type, id }: MyDeckRef) {
  return $fetch("/api/my-decks", { method: "DELETE", body: { type, id } });
}
