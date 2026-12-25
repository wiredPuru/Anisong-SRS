import type { LyricSyllable, LyricsLine } from "./lyrics.ts";

export interface KaraokeLine {
  startMs: number;
  endMs: number;
  syllables: LyricSyllable[];
}

interface AssEvent {
  kind: "Comment" | "Dialogue";
  startMs: number;
  endMs: number;
  effect: string;
  text: string;
}

const TIMESTAMP = /^(\d+):(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/;
const K_TAG = /\\[kK][fo]?\s*(\d+(?:\.\d+)?)/;
const OVERRIDE = /\{[^}]*\}/g;
// A line that breaks for longer than this gets a blank line, as an LRC blank
// line does, so the overlay shows the next line through an instrumental.
export const GAP_THRESHOLD_MS = 2000;

function parseTimestamp(text: string): number | null {
  const match = TIMESTAMP.exec(text.trim());
  if (!match) return null;
  const fraction = match[4] ? Number(match[4].padEnd(3, "0")) : 0;
  return ((Number(match[1]) * 60 + Number(match[2])) * 60 + Number(match[3])) * 1000 + fraction;
}

function readEvents(text: string): AssEvent[] {
  const events: AssEvent[] = [];
  let inEvents = false;
  let fields: string[] = [];
  for (const raw of text.replace(/^﻿/, "").split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("[")) {
      inEvents = line.toLowerCase() === "[events]";
      continue;
    }
    if (!inEvents) continue;
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trimStart();
    if (key === "Format") {
      fields = value.split(",").map((field) => field.trim().toLowerCase());
      continue;
    }
    if ((key !== "Comment" && key !== "Dialogue") || !fields.length) continue;
    const parts = value.split(",");
    if (parts.length < fields.length) continue;
    // Text is the last field and may itself contain commas.
    const cells = [...parts.slice(0, fields.length - 1), parts.slice(fields.length - 1).join(",")];
    const cell = (name: string) => cells[fields.indexOf(name)] ?? "";
    const startMs = parseTimestamp(cell("start"));
    const endMs = parseTimestamp(cell("end"));
    if (startMs === null || endMs === null) continue;
    events.push({ kind: key, startMs, endMs, effect: cell("effect").trim(), text: cell("text") });
  }
  return events;
}

function cleanText(text: string): string {
  return text.replace(OVERRIDE, "").replace(/\\[Nnh]/g, " ");
}

function parseSyllables(text: string, lineStartMs: number): LyricSyllable[] {
  const syllables: LyricSyllable[] = [];
  let clock = lineStartMs;
  let pending: { startMs: number; durationMs: number; text: string } = { startMs: clock, durationMs: 0, text: "" };
  const flush = () => {
    if (pending.text.trim() !== "") syllables.push({ text: pending.text, startMs: pending.startMs, durationMs: pending.durationMs });
  };
  // Split keeps each {...} block and the text that follows it.
  for (const piece of text.split(/(\{[^}]*\})/)) {
    if (piece.startsWith("{") && piece.endsWith("}")) {
      const k = K_TAG.exec(piece);
      if (!k) continue;
      flush();
      const durationMs = Math.round(Number(k[1]) * 10);
      pending = { startMs: clock, durationMs, text: "" };
      clock += durationMs;
    } else {
      pending.text += cleanText(piece);
    }
  }
  flush();
  return syllables;
}

// Raw timing lives in Comment lines marked "karaoke"; Dialogue lines are effects
// generated from them. Files without that split carry \k tags on plain Dialogue.
export function parseKaraokeAss(text: string): KaraokeLine[] {
  const events = readEvents(text);
  const comments = events.filter((event) => event.kind === "Comment" && event.effect.toLowerCase() === "karaoke");
  const sources = comments.length
    ? comments
    : events.filter((event) => event.kind === "Dialogue" && event.effect === "" && K_TAG.test(event.text));
  return sources
    .map((event) => ({ startMs: event.startMs, endMs: event.endMs, syllables: parseSyllables(event.text, event.startMs) }))
    .filter((line) => line.syllables.length > 0)
    .sort((a, b) => a.startMs - b.startMs);
}

function gapLine(timeMs: number): LyricsLine {
  return { timeMs, japanese: null, romaji: null, syllables: null };
}

export function karaokeLyricsLines(lines: KaraokeLine[]): LyricsLine[] {
  const result: LyricsLine[] = [];
  lines.forEach((line, index) => {
    const romaji = line.syllables.map((syllable) => syllable.text).join("").replace(/\s+/g, " ").trim();
    result.push({ timeMs: line.startMs, japanese: null, romaji, syllables: line.syllables });
    const next = lines[index + 1];
    if (!next || next.startMs - line.endMs > GAP_THRESHOLD_MS) result.push(gapLine(line.endMs));
  });
  return result;
}
