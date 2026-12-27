import type { PartyHostState } from "~/composables/usePartyHost";
import { CHOICE_CATEGORIES, type ChoiceCategory } from "./partyChoiceCategories";

// Hand-kept copies of server/utils/partyPoints.ts and partyTyping.ts.
export type AnswerCategory = "anime" | "slot" | "song" | "artist";
export type PartyMark = AnswerCategory | "choice";
export type PartyMarks = Partial<Record<PartyMark, number>>;
export type TypedField = "anime" | "song" | "artist";
export type TypedAnswer = Record<TypedField, string>;
export interface PartyPoints {
  answers: Record<AnswerCategory, number>;
  choices: Record<ChoiceCategory, number>;
}
export const POINTS_MAX = 100;

export const ANSWER_CATEGORIES: readonly { id: AnswerCategory; label: string }[] = [
  { id: "anime", label: "Anime" },
  { id: "slot", label: "OP/ED number" },
  { id: "song", label: "Song" },
  { id: "artist", label: "Artist" },
];
export const TYPED_FIELDS: readonly { id: TypedField; label: string }[] = [
  { id: "anime", label: "Anime" },
  { id: "song", label: "Song" },
  { id: "artist", label: "Artist" },
];
export const CHOICE_POINT_LABELS: readonly { id: ChoiceCategory; label: string }[] = CHOICE_CATEGORIES.map(({ id, label }) => ({ id, label: label.replace(/ \(.*\)$/, "") }));

export interface MarkToggle {
  mark: PartyMark;
  label: string;
  on: boolean;
  /** What it gave, or what it would give. */
  points: number;
}

type MarkHost = Pick<PartyHostState, "index" | "queue" | "marks" | "points" | "choices" | "stake">;

/** One player's toggles for the current song; something worth nothing shows only while it is marked. */
export function markToggles(host: MarkHost, playerId: number): MarkToggle[] {
  if (!host.queue[host.index]) return [];
  const marks = host.marks[playerId] ?? {};
  const { stake } = host;
  const multiplier = stake && (stake.playerId === null || stake.playerId === playerId) ? stake.multiplier : 1;
  const toggle = (mark: PartyMark, label: string, worth: number): MarkToggle => ({ mark, label, on: marks[mark] !== undefined, points: marks[mark] ?? worth * multiplier });
  return [
    ...ANSWER_CATEGORIES.map(({ id, label }) => toggle(id, label, host.points.answers[id])),
    toggle("choice", "Multiple choice", host.choices ? host.points.choices[host.choices.category] : 0),
  ].filter(({ on, points }) => on || points > 0);
}

/** What a player typed, box by box; empty when they typed nothing. */
export function typedLines(typed: TypedAnswer | undefined): { label: string; text: string }[] {
  if (!typed) return [];
  return TYPED_FIELDS.filter(({ id }) => typed[id]).map(({ id, label }) => ({ label, text: typed[id] }));
}

/** A points box's text as a value the server takes, or null when it is not one. */
export function parsePointsInput(text: string): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const value = Number(text);
  return value <= POINTS_MAX ? value : null;
}
