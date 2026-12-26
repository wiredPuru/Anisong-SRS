import type { PartyAnswer } from "./partyGame.ts";

/**
 * How much of a clip is checked. A logo can come after a cold open or at the
 * very end, and random start can land on it, so this covers a full TV-size
 * song. At one frame a second it stays under Claude's 100 images a request.
 */
export const CENSOR_SCAN_SECONDS = 90;
export const CENSOR_FRAMES_PER_SECOND = 1;
export const CENSOR_FRAME_WIDTH = 768;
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

export function censorPrompt(answer: PartyAnswer, frameCount: number, size: ImageSize): string {
  const titles = [...new Set([answer.animeTitleEnglish, answer.animeTitleRomaji, answer.animeTitleNative])].filter(Boolean);
  return [
    `These are ${frameCount} frames, numbered 1 to ${frameCount}, one second apart, from an anime opening or ending. Each is ${size.width}x${size.height} pixels.`,
    "The video is played in a guess-the-anime game, so on-screen text that gives the answer away has to be blurred.",
    `Anime title: ${JSON.stringify(titles)}`,
    `Song: ${JSON.stringify(answer.songTitle)}`,
    `Artist: ${JSON.stringify(answer.artistName)}`,
    "",
    "In every frame, find:",
    '- "anime": the title or logo of the anime in any language or script, including a subtitle, a partly drawn or fading logo, and a stylised one.',
    '- "song": the title of the song.',
    '- "artist": the singer or band, and the rest of that song credit (lyrics, composer, arranger, record label).',
    "Leave out other staff credits, signs, and scenery text that do not name the anime, song or artist.",
    "One box must cover all of a logo or a credit block, with nothing sticking out. Check each frame on its own: the text can move or fade.",
    "",
    "Reply with JSON only, no other words, listing only frames that need a box, with pixel coordinates of the top left and bottom right corners:",
    '{"boxes":[{"frame":4,"kind":"anime","x1":100,"y1":80,"x2":600,"y2":300}]}',
    'If no frame needs one, reply {"boxes":[]}.',
  ].join("\n");
}

/** Claude's reply as frame boxes in picture fractions, or null when it is not the JSON asked for. */
export function parseCensorReply(text: string, frameCount: number, size: ImageSize): CensorFrameBox[] | null {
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
    if (!Number.isInteger(frame) || frame < 1 || frame > frameCount) continue;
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

/** Two boxes are the same text if joining them adds little empty area. */
function isSameArea(a: Rect, b: Rect): boolean {
  const joined = union(a, b);
  return joined.w * joined.h <= 1.5 * Math.max(a.w * a.h, b.w * b.h);
}

// Claude's boxes are close, not exact, so each grows a little on every side.
const MARGIN = 0.025;
// One frame where the text was missed does not split a box in two.
const MAX_FRAME_GAP = 2;

const round = (value: number) => Math.round(value * 10000) / 10000;

/**
 * Joins the same text across neighbouring frames into one box with a time
 * range. The text may have appeared or gone at any point before the next frame
 * without it, and ffmpeg takes each frame from up to half a step either side of
 * its time, so the range reaches a step and a half past both ends.
 */
export function mergeCensorFrames(found: readonly CensorFrameBox[]): PartyCensorBox[] {
  const spans: (Rect & { kind: PartyCensorKind; first: number; last: number })[] = [];
  for (const box of [...found].sort((a, b) => a.frame - b.frame)) {
    const span = spans.find((open) => open.kind === box.kind && box.frame - open.last <= MAX_FRAME_GAP && isSameArea(open, box));
    if (span) Object.assign(span, union(span, box), { last: box.frame });
    else spans.push({ x: box.x, y: box.y, w: box.w, h: box.h, kind: box.kind, first: box.frame, last: box.frame });
  }
  return spans.map((span) => {
    const x = Math.max(0, span.x - MARGIN);
    const y = Math.max(0, span.y - MARGIN);
    return {
      start: Math.max(0, (span.first - 2.5) * FRAME_STEP),
      end: (span.last + 0.5) * FRAME_STEP,
      x: round(x),
      y: round(y),
      w: round(Math.min(1, span.x + span.w + MARGIN) - x),
      h: round(Math.min(1, span.y + span.h + MARGIN) - y),
      kind: span.kind,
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
