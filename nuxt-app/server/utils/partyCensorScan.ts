import type { PartyAnswer } from "./partyGame.ts";

/** The whole song is checked, since a title can show up anywhere; this only caps a stray full-length file. */
export const CENSOR_SCAN_SECONDS = 300;
/** Claude takes at most 100 pictures in one message. */
export const CENSOR_FRAMES_PER_CHUNK = 60;
/** Raised when scans start finding more, so clips scanned the old way are scanned again. */
export const CENSOR_SCAN_VERSION = 2;
export const CENSOR_FRAMES_PER_SECOND = 2;
export const CENSOR_FRAME_WIDTH = 512;
const FRAME_STEP = 1 / CENSOR_FRAMES_PER_SECOND;

export const CENSOR_KINDS = ["anime", "song", "artist"] as const;
export type PartyCensorKind = (typeof CENSOR_KINDS)[number];

/** A blurred area of the picture: clip seconds, and fractions of the frame. */
export interface PartyCensorBox {
  start: number;
  end: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: PartyCensorKind;
}

export interface CensorFrameBox extends Pick<PartyCensorBox, "x" | "y" | "w" | "h" | "kind"> {
  frame: number;
}

export interface CensorUsage {
  inputTokens: number;
  outputTokens: number;
  /** What the same call would cost on the paid API; a subscription is not billed this. */
  costUsd: number;
}

export interface ImageSize {
  width: number;
  height: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isKind = (value: unknown): value is PartyCensorKind => CENSOR_KINDS.includes(value as PartyCensorKind);

/** A JPEG's pixel size, read from its start-of-frame header. */
export function jpegSize(data: Uint8Array): ImageSize | null {
  let at = 2;
  while (at + 9 < data.length && data[at] === 0xff) {
    const marker = data[at + 1]!;
    const isFrameHeader = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrameHeader) return { height: (data[at + 5]! << 8) | data[at + 6]!, width: (data[at + 7]! << 8) | data[at + 8]! };
    at += 2 + ((data[at + 2]! << 8) | data[at + 3]!);
  }
  return null;
}

export interface FrameRange {
  first: number;
  last: number;
}

/** Splits a clip's frames, numbered from 1, into the ranges sent to Claude. */
export function frameChunks(count: number, size = CENSOR_FRAMES_PER_CHUNK): FrameRange[] {
  const chunks: FrameRange[] = [];
  for (let first = 1; first <= count; first += size) chunks.push({ first, last: Math.min(count, first + size - 1) });
  return chunks;
}

export function censorPrompt(answer: PartyAnswer, frames: FrameRange, size: ImageSize): string {
  const titles = [...new Set([answer.animeTitleEnglish, answer.animeTitleRomaji, answer.animeTitleNative])].filter(Boolean);
  return [
    `These are frames ${frames.first} to ${frames.last} of an anime opening or ending, ${CENSOR_FRAMES_PER_SECOND} a second. Each is ${size.width}x${size.height} pixels.`,
    "The video is played in a guess-the-anime game, so on-screen text that gives the answer away has to be blurred.",
    `Anime title: ${JSON.stringify(titles)}`,
    `Song: ${JSON.stringify(answer.songTitle)}`,
    `Artist: ${JSON.stringify(answer.artistName)}`,
    "",
    "In every frame, find:",
    '- "anime": the title or logo of the anime in any language or script, including a subtitle, a stylised one, one that is partly drawn, fading, or partly off the edge of the picture, and one on a prop such as a book or a sign. A title card for the episode or story counts too.',
    '- "song": the title of the song, also where the lyrics on screen say it.',
    '- "artist": the singer or band, and the rest of that song credit (lyrics, composer, arranger, record label).',
    "Leave out other staff credits, lyrics, signs, and scenery text that do not name the anime, song or artist.",
    "One box must cover all of a logo or a credit block, with nothing sticking out. Check each frame on its own and list every frame the text is in: it can move, fade, or come back later.",
    "",
    "Reply with JSON only, no other words, listing only frames that need a box, with pixel coordinates of the top left and bottom right corners:",
    '{"boxes":[{"frame":4,"kind":"anime","x1":100,"y1":80,"x2":600,"y2":300}]}',
    'If no frame needs one, reply {"boxes":[]}.',
  ].join("\n");
}

/** Claude's reply as frame boxes in picture fractions, or null when it is not the JSON asked for. */
export function parseCensorReply(text: string, frames: FrameRange, size: ImageSize): CensorFrameBox[] | null {
  const from = text.indexOf("{");
  const to = text.lastIndexOf("}");
  if (from < 0 || to <= from) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(from, to + 1));
  } catch {
    return null;
  }
  const list = (raw as { boxes?: unknown }).boxes;
  if (!Array.isArray(list)) return null;
  const boxes: CensorFrameBox[] = [];
  for (const entry of list) {
    if (typeof entry !== "object" || entry === null) return null;
    const { frame, kind, x1, y1, x2, y2 } = entry as Record<string, unknown>;
    if (!isNumber(frame) || !isNumber(x1) || !isNumber(y1) || !isNumber(x2) || !isNumber(y2)) return null;
    if (!Number.isInteger(frame) || frame < frames.first || frame > frames.last) continue;
    const left = clamp(Math.min(x1, x2) / size.width, 0, 1);
    const right = clamp(Math.max(x1, x2) / size.width, 0, 1);
    const top = clamp(Math.min(y1, y2) / size.height, 0, 1);
    const bottom = clamp(Math.max(y1, y2) / size.height, 0, 1);
    if (right <= left || bottom <= top) continue;
    boxes.push({ frame, kind: isKind(kind) ? kind : "anime", x: left, y: top, w: right - left, h: bottom - top });
  }
  return boxes;
}

type Rect = Pick<PartyCensorBox, "x" | "y" | "w" | "h">;

function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// Claude's boxes are close, not exact, so each grows on every side.
const MARGIN = 0.04;
// Frames where the text was missed do not end its blur.
const MAX_FRAME_GAP = 4;
// An edge that wanders further than Claude's own wobble means the text moved.
const MOVED = 0.1;
// A logo this big has too much edge to risk a box that is slightly off.
const LARGE_AREA = 0.15;

const round = (value: number) => Math.round(value * 10000) / 10000;

interface Span {
  kind: PartyCensorKind;
  first: number;
  last: number;
  /** One per frame. */
  areas: Rect[];
}

function hasMoved(areas: readonly Rect[]): boolean {
  const edges: ((area: Rect) => number)[] = [(a) => a.x, (a) => a.y, (a) => a.x + a.w, (a) => a.y + a.h];
  return edges.some((edge) => {
    const values = areas.map(edge);
    return Math.max(...values) - Math.min(...values) > MOVED;
  });
}

/** One box per text and frame; the anime title is one text however many pieces it was given in. */
function byFrame(found: readonly CensorFrameBox[]): CensorFrameBox[] {
  const boxes: CensorFrameBox[] = [];
  for (const box of [...found].sort((a, b) => a.frame - b.frame)) {
    const same = boxes.find((other) => other.frame === box.frame && other.kind === box.kind && (box.kind === "anime" || overlaps(other, box)));
    if (same) Object.assign(same, union(same, box));
    else boxes.push({ ...box });
  }
  return boxes;
}

/**
 * Joins the same text across neighbouring frames into one box with a time
 * range. The range reaches a full step past the first and last frame, since the
 * text may have appeared or gone at any point between two frames. Text that
 * moves, or a large logo, blurs the whole picture instead: a still box cannot
 * be trusted to keep covering it.
 */
export function mergeCensorFrames(found: readonly CensorFrameBox[]): PartyCensorBox[] {
  const spans: Span[] = [];
  for (const { frame, kind, ...area } of byFrame(found)) {
    // A credit somewhere else is another credit; a title somewhere else has moved.
    const span = spans.find((open) => open.kind === kind && open.last < frame && frame - open.last <= MAX_FRAME_GAP && (kind === "anime" || overlaps(open.areas.at(-1)!, area)));
    if (span) {
      span.last = frame;
      span.areas.push(area);
    } else spans.push({ kind, first: frame, last: frame, areas: [area] });
  }
  return spans.map(({ kind, first, last, areas }) => {
    const time = { start: Math.max(0, (first - 2) * FRAME_STEP), end: last * FRAME_STEP };
    const all = areas.reduce(union);
    if (hasMoved(areas) || all.w * all.h >= LARGE_AREA) return { ...time, x: 0, y: 0, w: 1, h: 1, kind };
    const x = Math.max(0, all.x - MARGIN);
    const y = Math.max(0, all.y - MARGIN);
    return {
      ...time,
      x: round(x),
      y: round(y),
      w: round(Math.min(1, all.x + all.w + MARGIN) - x),
      h: round(Math.min(1, all.y + all.h + MARGIN) - y),
      kind,
    };
  });
}

/** Boxes read back from the database; anything malformed is dropped. */
export function parseSavedBoxes(raw: unknown): PartyCensorBox[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((box): box is PartyCensorBox => {
    if (typeof box !== "object" || box === null) return false;
    const { start, end, x, y, w, h, kind } = box as Record<string, unknown>;
    return [start, end, x, y, w, h].every(isNumber) && isKind(kind);
  });
}

export type ClaudeReply = { text: string; usage: CensorUsage } | { error: string };

/** The final answer and usage from `claude --output-format stream-json`. */
export function parseClaudeOutput(output: string): ClaudeReply | null {
  for (const line of output.split("\n").reverse()) {
    let event: Record<string, unknown>;
    try {
      event = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    if (event?.type !== "result") continue;
    const text = typeof event.result === "string" ? event.result : "";
    if (event.is_error === true || event.subtype !== "success") return { error: text || "Claude could not finish the scan" };
    const usage = (event.usage ?? {}) as Record<string, unknown>;
    const count = (key: string) => (isNumber(usage[key]) ? usage[key] : 0);
    return {
      text,
      usage: {
        inputTokens: count("input_tokens") + count("cache_creation_input_tokens") + count("cache_read_input_tokens"),
        outputTokens: count("output_tokens"),
        costUsd: isNumber(event.total_cost_usd) ? event.total_cost_usd : 0,
      },
    };
  }
  return null;
}

export function addUsage(a: CensorUsage, b: CensorUsage): CensorUsage {
  return { inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens, costUsd: a.costUsd + b.costUsd };
}
