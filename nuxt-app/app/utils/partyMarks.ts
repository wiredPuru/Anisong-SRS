import type { PartyHostState } from "~/composables/usePartyHost";
import type { PartyIconName } from "./partyIcons";
import { CHOICE_CATEGORIES, type ChoiceCategory } from "./partyChoiceCategories";

// Hand-kept copies of server/utils/partyPoints.ts and partyTyping.ts.
export type AnswerCategory = "anime" | "slot" | "song" | "artist";
export type PartyMark = AnswerCategory | "choice" | "own";
export type PartyMarks = Partial<Record<PartyMark, number>>;
export type TypedField = "anime" | "slot" | "song" | "artist";
export type TypedAnswer = Record<TypedField, string>;
export type NumberCategory = "year" | "score";
export type NameCategory = Exclude<ChoiceCategory, NumberCategory>;
export interface NumberPoints {
  exact: number;
  closest: number;
  near: number;
  within: number;
}
export interface PartyPoints {
  answers: Record<AnswerCategory, number>;
  choices: Record<NameCategory, number>;
  numbers: Record<NumberCategory, NumberPoints>;
  other: { wrongBuzz: number; step: number; cooldown: number };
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
  { id: "slot", label: "OP/ED" },
  { id: "song", label: "Song" },
  { id: "artist", label: "Artist" },
];
const NUMBER_POINT_ROWS = [
  { id: "exact", label: "Right on" },
  { id: "closest", label: "Closest guess" },
  { id: "near", label: "Near enough" },
  { id: "within", label: "Near enough is within" },
];
const NUMBER_POINT_HINT = "A guess gets the best one it fits. Everyone tied for closest gets it. Set one to 0 to leave it out.";

/** The Points panel, group by group; `path` is where the values sit in PartyPoints. */
export const POINT_GROUPS: readonly { path: readonly string[]; title: string; hint: string; rows: readonly { id: string; label: string; min?: number }[] }[] = [
  { path: ["answers"], title: "Answers", hint: "For typed answers and the scoreboard toggles. Set one to 0 to leave it out.", rows: ANSWER_CATEGORIES },
  { path: ["choices"], title: "Multiple choice", hint: "For a right pick, by what the question asks.", rows: CHOICE_CATEGORIES.filter(({ id }) => id !== "year" && id !== "score") },
  { path: ["numbers", "year"], title: "Guess the year", hint: NUMBER_POINT_HINT, rows: NUMBER_POINT_ROWS },
  { path: ["numbers", "score"], title: "Guess the AniList score", hint: NUMBER_POINT_HINT, rows: NUMBER_POINT_ROWS },
  {
    path: ["other"],
    title: "Buzzer and buttons",
    hint: "After a buzz, giving that player points means right and pressing play means wrong. A Hyper Risk song takes at least the anime points for a wrong one. On a YouTube video, whoever answered waits before their next buzz; 0 turns that off.",
    rows: [
      { id: "wrongBuzz", label: "Wrong buzz takes away" },
      { id: "step", label: "Scoreboard + and − buttons", min: 1 },
      { id: "cooldown", label: "YouTube: seconds before buzzing again" },
    ],
  },
];

export function pointValue(points: PartyPoints, path: readonly string[], id: string): number {
  return [...path, id].reduce<unknown>((at, key) => (at as Record<string, unknown>)[key], points) as number;
}

export function withPointValue(points: PartyPoints, path: readonly string[], id: string, value: number): PartyPoints {
  const copy = JSON.parse(JSON.stringify(points)) as PartyPoints;
  const group = path.reduce<unknown>((at, key) => (at as Record<string, unknown>)[key], copy) as Record<string, number>;
  group[id] = value;
  return copy;
}

/** What a year or score guess can earn, for the phones: "Right on 2, closest 1, within 5 off 1". */
export function numberScoringLine({ exact, closest, near, within }: NumberPoints): string {
  const parts = [exact && `right on ${exact}`, closest && `closest ${closest}`, near && `within ${within} off ${near}`].filter(Boolean);
  return parts.length ? `Points: ${parts.join(", ")}` : "";
}

/** The tag that stands for each kind of point on the display and the phones. */
export const MARK_ICONS: Record<PartyMark, { icon: PartyIconName; label: string }> = {
  anime: { icon: "tv", label: "Anime" },
  slot: { icon: "hashtagSquare", label: "OP/ED" },
  song: { icon: "musicNotes", label: "Song" },
  artist: { icon: "microphone3", label: "Artist" },
  choice: { icon: "questionCircle", label: "Multiple choice" },
  own: { icon: "medalRibbonStar", label: "Own card" },
};

export interface MarkToggle {
  mark: PartyMark;
  label: string;
  on: boolean;
  /** What it gave, or what it would give. */
  points: number;
}

type MarkHost = Pick<PartyHostState, "index" | "queue" | "marks" | "points" | "choices" | "choiceWorth" | "stake">;

/** One player's toggles for the current song; something worth nothing shows only while it is marked. */
export function markToggles(host: MarkHost, playerId: number): MarkToggle[] {
  if (!host.queue[host.index]) return [];
  const marks = host.marks[playerId] ?? {};
  const { stake } = host;
  const multiplier = stake && (stake.playerId === null || stake.playerId === playerId) ? stake.multiplier : 1;
  const toggle = (mark: PartyMark, label: string, worth: number): MarkToggle => ({ mark, label, on: marks[mark] !== undefined, points: marks[mark] ?? worth * multiplier });
  return [
    ...ANSWER_CATEGORIES.map(({ id, label }) => toggle(id, id === "slot" ? "OP/ED" : label, host.points.answers[id])),
    toggle("choice", "Multiple choice", host.choices ? (host.choiceWorth[playerId] ?? 0) : 0),
  ].filter(({ on, points }) => on || points > 0);
}

/** What a player typed, box by box; empty when they typed nothing. */
export function typedLines(typed: TypedAnswer | undefined): { label: string; text: string }[] {
  if (!typed) return [];
  return TYPED_FIELDS.filter(({ id }) => typed[id]).map(({ id, label }) => ({ label, text: typedText(id, typed[id]) }));
}

export const TYPED_SLOT_MAX = 99;

/** A picked slot ("OP1", "IN"), or null when none is picked; an insert has no number. */
export function parseTypedSlot(slot: string): { type: "OP" | "ED" | "IN"; number: number } | null {
  if (slot === "IN") return { type: "IN", number: 0 };
  const match = /^(OP|ED)(\d+)$/.exec(slot);
  return match ? { type: match[1] as "OP" | "ED", number: Number(match[2]) } : null;
}

export function typedText(field: TypedField, value: string): string {
  const slot = field === "slot" ? parseTypedSlot(value) : null;
  if (!slot) return value;
  return slot.type === "IN" ? "Insert" : `${slot.type === "OP" ? "Opening" : "Ending"} ${slot.number}`;
}

type ReadyHost = Pick<PartyHostState, "typingEnabled" | "phase" | "choices" | "choicesLoading" | "choicePicks" | "typedReady" | "scoreboard">;

/** Who has submitted or locked in, out of the phones that still can; null while no answers are being taken. */
export function answerReadiness(host: ReadyHost): { ready: number[]; total: number } | null {
  if (host.phase !== "guessing" || host.choicesLoading || (!host.choices && !host.typingEnabled)) return null;
  const isReady = (id: number) => (host.choices ? host.choicePicks[id] !== undefined : host.typedReady.includes(id));
  const counted = host.scoreboard.players.filter((player) => player.phone && (player.connected || isReady(player.id)));
  return { ready: counted.filter((player) => isReady(player.id)).map((player) => player.id), total: counted.length };
}

/** A points box's text as a value the server takes, or null when it is not one. */
export function parsePointsInput(text: string, min = 0): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const value = Number(text);
  return value >= min && value <= POINTS_MAX ? value : null;
}
