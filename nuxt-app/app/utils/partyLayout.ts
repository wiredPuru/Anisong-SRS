/** The party display's floating pieces the host can move and resize (feature 91b). */
export const PARTY_PIECES = [
  "reveal",
  "showList",
  "scoreboard",
  "join",
  "hints",
  "choices",
  "stake",
  "buzz",
  "banner",
  "skip",
  "thanks",
  "podium",
  "standings",
  "funStats",
] as const;
export type PartyPieceId = (typeof PARTY_PIECES)[number];

/** Where a piece's anchor sits, as fractions of the display, and its size. */
export interface PartyPlacement {
  x: number;
  y: number;
  scale: number;
  /** Times its normal width, for pieces that can be widened; absent means 1. */
  width?: number;
}
/** The point of a piece that stays put: 0 is its left/top edge, 1 its right/bottom. */
export interface PartyAnchor {
  ax: 0 | 0.5 | 1;
  ay: 0 | 0.5 | 1;
}
export type PartyLayout = Record<PartyPieceId, PartyPlacement>;

export const LAYOUT_STORAGE_KEY = "gaqSrs:partyLayout";
const LAYOUT_VERSION = 1;
export const SCALE_MIN = 0.4;
export const SCALE_MAX = 3;
export const WIDTH_MIN = 0.5;
export const WIDTH_MAX = 2.5;
/** Pieces whose width can be changed on its own, without scaling their text. */
export const WIDTH_PIECES: readonly PartyPieceId[] = ["scoreboard", "showList"];
// Below this many pixels from the anchor, a resize has no direction to read.
const RESIZE_DEAD_ZONE_PX = 4;

export const PIECE_ANCHORS: Record<PartyPieceId, PartyAnchor> = {
  reveal: { ax: 0.5, ay: 1 },
  showList: { ax: 0, ay: 0 },
  scoreboard: { ax: 1, ay: 0 },
  join: { ax: 0, ay: 1 },
  hints: { ax: 0.5, ay: 0.5 },
  choices: { ax: 0.5, ay: 1 },
  stake: { ax: 0.5, ay: 0 },
  buzz: { ax: 0.5, ay: 0.5 },
  banner: { ax: 0.5, ay: 0.5 },
  skip: { ax: 0.5, ay: 0.5 },
  thanks: { ax: 0.5, ay: 0 },
  podium: { ax: 0, ay: 0 },
  standings: { ax: 0, ay: 0 },
  funStats: { ax: 1, ay: 0 },
};

// Approximates the fixed spots each piece had before it could move.
export const DEFAULT_LAYOUT: PartyLayout = {
  reveal: { x: 0.5, y: 0.96, scale: 1 },
  showList: { x: 0.015, y: 0.09, scale: 1 },
  scoreboard: { x: 0.985, y: 0.09, scale: 1 },
  join: { x: 0.015, y: 0.98, scale: 1 },
  hints: { x: 0.5, y: 0.5, scale: 1 },
  choices: { x: 0.5, y: 0.97, scale: 1 },
  stake: { x: 0.5, y: 0.02, scale: 1 },
  buzz: { x: 0.5, y: 0.5, scale: 1 },
  banner: { x: 0.5, y: 0.5, scale: 1 },
  skip: { x: 0.5, y: 0.5, scale: 1 },
  thanks: { x: 0.5, y: 0.03, scale: 1 },
  podium: { x: 0.03, y: 0.2, scale: 1 },
  standings: { x: 0.03, y: 0.68, scale: 1 },
  funStats: { x: 0.97, y: 0.2, scale: 1 },
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function validPlacement(value: unknown): PartyPlacement | null {
  if (!value || typeof value !== "object") return null;
  const { x, y, scale, width } = value as Record<string, unknown>;
  const inRange = (n: unknown, min: number, max: number): n is number =>
    typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
  if (!inRange(x, 0, 1) || !inRange(y, 0, 1) || !inRange(scale, SCALE_MIN, SCALE_MAX)) return null;
  return inRange(width, WIDTH_MIN, WIDTH_MAX) ? { x, y, scale, width } : { x, y, scale };
}

/** A saved layout, piece by piece, with anything unreadable left at its default. */
export function parseLayout(raw: string | null): PartyLayout {
  const layout = { ...DEFAULT_LAYOUT };
  if (!raw) return layout;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return layout;
  }
  if (!parsed || typeof parsed !== "object") return layout;
  const { v, pieces } = parsed as { v?: unknown; pieces?: unknown };
  if (v !== LAYOUT_VERSION || !pieces || typeof pieces !== "object") return layout;
  for (const id of PARTY_PIECES) {
    const placement = validPlacement((pieces as Record<string, unknown>)[id]);
    if (placement) layout[id] = placement;
  }
  return layout;
}

const samePlacement = (a: PartyPlacement, b: PartyPlacement) =>
  a.x === b.x && a.y === b.y && a.scale === b.scale && (a.width ?? 1) === (b.width ?? 1);

/** Groups the host edits one at a time, so arranging stays manageable. */
export const PIECE_CATEGORIES = [
  { id: "main", label: "Main", pieces: ["reveal", "showList", "scoreboard"] },
  { id: "game", label: "Game", pieces: ["stake", "hints", "join", "buzz", "banner", "skip"] },
  { id: "choices", label: "Multiple choice", pieces: ["choices"] },
  { id: "results", label: "Results", pieces: ["thanks", "podium", "standings", "funStats"] },
] as const satisfies readonly { id: string; label: string; pieces: readonly PartyPieceId[] }[];
export type PartyCategoryId = (typeof PIECE_CATEGORIES)[number]["id"];

export const PIECE_LABELS: Record<PartyPieceId, string> = {
  reveal: "Answer",
  showList: "Openings and endings",
  scoreboard: "Scores and rules",
  join: "Join chip",
  hints: "Hints",
  choices: "Answer options",
  stake: "Challenge badge",
  buzz: "Buzz-in name",
  banner: "Host banner",
  skip: "Skipping label",
  thanks: "Thanks for playing",
  podium: "Podium",
  standings: "Everyone else",
  funStats: "Fun stats",
};

export function categoryOf(piece: PartyPieceId): PartyCategoryId {
  return PIECE_CATEGORIES.find((category) => (category.pieces as readonly PartyPieceId[]).includes(piece))!.id;
}

/** How the multiple-choice options are arranged. */
export const CHOICE_STYLES = [
  { id: "grid", label: "2 by 2 grid" },
  { id: "list", label: "Stacked list" },
  { id: "row", label: "One row" },
] as const;
export type ChoiceStyle = (typeof CHOICE_STYLES)[number]["id"];

/** Choices about the pieces that are not where they sit. */
export interface PartyLayoutSettings {
  hidden: PartyPieceId[];
  choiceStyle: ChoiceStyle;
}
export const DEFAULT_SETTINGS: PartyLayoutSettings = { hidden: [], choiceStyle: "grid" };

/** The hidden pieces and choice arrangement from a saved layout; defaults for anything unreadable. */
export function parseLayoutSettings(raw: string | null): PartyLayoutSettings {
  if (!raw) return { ...DEFAULT_SETTINGS, hidden: [] };
  try {
    const { hidden, choiceStyle } = JSON.parse(raw) as { hidden?: unknown; choiceStyle?: unknown };
    return {
      hidden: Array.isArray(hidden) ? PARTY_PIECES.filter((id) => hidden.includes(id)) : [],
      choiceStyle: CHOICE_STYLES.some((style) => style.id === choiceStyle) ? (choiceStyle as ChoiceStyle) : "grid",
    };
  } catch {
    return { ...DEFAULT_SETTINGS, hidden: [] };
  }
}

/** Stores only the pieces moved from their default, and settings that are not the default. */
export function serializeLayout(layout: PartyLayout, settings: PartyLayoutSettings = DEFAULT_SETTINGS): string {
  const pieces: Partial<PartyLayout> = {};
  for (const id of PARTY_PIECES) {
    if (!samePlacement(layout[id], DEFAULT_LAYOUT[id])) pieces[id] = layout[id];
  }
  return JSON.stringify({
    v: LAYOUT_VERSION,
    pieces,
    ...(settings.hidden.length ? { hidden: settings.hidden } : {}),
    ...(settings.choiceStyle !== "grid" ? { choiceStyle: settings.choiceStyle } : {}),
  });
}

/** Moves the anchor by `dx`/`dy` fractions of the display, keeping it on screen. */
export function movePlacement(placement: PartyPlacement, dx: number, dy: number): PartyPlacement {
  return { ...placement, x: clamp(placement.x + dx, 0, 1), y: clamp(placement.y + dy, 0, 1) };
}

/** Spacing of the alignment grid, as a fraction of the display (2.5%, so 40 cells across). */
export const GRID_STEP = 0.025;

/** Rounds the anchor to the nearest grid line, so pieces line up with each other. */
export function snapPlacement(placement: PartyPlacement, step: number = GRID_STEP): PartyPlacement {
  const snap = (n: number) => clamp(Math.round(Math.round(n / step) * step * 1e6) / 1e6, 0, 1);
  return { ...placement, x: snap(placement.x), y: snap(placement.y) };
}

type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Scales by how much farther from (or nearer to) the anchor the pointer is
 * than where the drag started. `start` is the placement when the drag began.
 */
export function resizePlacement(start: PartyPlacement, anchorPx: Point, startPointerPx: Point, pointerPx: Point): PartyPlacement {
  const from = distance(anchorPx, startPointerPx);
  if (from < RESIZE_DEAD_ZONE_PX) return start;
  const scale = clamp(start.scale * (distance(anchorPx, pointerPx) / from), SCALE_MIN, SCALE_MAX);
  return { ...start, scale };
}

/**
 * Widens or narrows a piece by dragging one side; the other side stays put.
 * `pieceWidthPx` is its width on screen when the drag began.
 */
export function resizeWidth(
  start: PartyPlacement,
  anchor: PartyAnchor,
  side: "left" | "right",
  pieceWidthPx: number,
  dxPx: number,
  displayWidthPx: number,
): PartyPlacement {
  if (pieceWidthPx <= 0 || displayWidthPx <= 0) return start;
  const from = start.width ?? 1;
  const width = clamp(from * ((pieceWidthPx + (side === "right" ? dxPx : -dxPx)) / pieceWidthPx), WIDTH_MIN, WIDTH_MAX);
  const grown = (pieceWidthPx * (width / from - 1)) / displayWidthPx;
  const shift = side === "right" ? anchor.ax * grown : -(1 - anchor.ax) * grown;
  return { ...start, width, x: clamp(start.x + shift, 0, 1) };
}

/** CSS that puts the anchor at (x, y) and scales around it. */
export function frameStyle(placement: PartyPlacement, anchor: PartyAnchor): Record<string, string> {
  return {
    left: `${placement.x * 100}%`,
    top: `${placement.y * 100}%`,
    transform: `translate(${-anchor.ax * 100}%, ${-anchor.ay * 100}%) scale(${placement.scale})`,
    transformOrigin: `${anchor.ax * 100}% ${anchor.ay * 100}%`,
  };
}
