export interface LyricsLine {
  timeMs: number | null;
  japanese: string | null;
  romaji: string | null;
}

export interface LyricsReply {
  songId: number;
  status: "synced" | "plain" | "none" | "offline" | "unavailable";
  lrclibId: number | null;
  durationSec: number | null;
  offsetMs: number;
  lines: LyricsLine[];
}

export interface LyricsVersion {
  lrclibId: number;
  trackName: string;
  artistName: string;
  durationSec: number;
  synced: boolean;
  japanese: boolean;
  titleMatch: boolean;
}

export interface LyricsVersionsReply {
  songId: number;
  status: "ok" | "offline" | "unavailable";
  currentLrclibId: number | null;
  versions: LyricsVersion[];
}

export interface LyricsLanguages {
  japanese: boolean;
  romaji: boolean;
}

export type LyricsBandState =
  | { kind: "loading" }
  | { kind: "catalog" }
  | { kind: "failed" }
  | { kind: "reply"; reply: LyricsReply };

export interface LyricWindow {
  previous: LyricsLine | null;
  current: LyricsLine | null;
  upcoming: LyricsLine | null;
}

export const DEFAULT_LYRICS_LANGUAGES: LyricsLanguages = { japanese: true, romaji: true };

function isGap(line: LyricsLine): boolean {
  return line.japanese === null && line.romaji === null;
}

// Lines arrive sorted by time; untimed (plain) lines are never active.
export function activeLyricIndex(lines: LyricsLine[], timeMs: number, offsetMs: number): number {
  let low = 0;
  let high = lines.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const stamp = lines[mid]!.timeMs;
    if (stamp === null) return -1;
    if (stamp + offsetMs <= timeMs) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}

function nextSung(lines: LyricsLine[], from: number): LyricsLine | null {
  for (let i = from; i < lines.length; i++) {
    if (!isGap(lines[i]!)) return lines[i]!;
  }
  return null;
}

function previousSung(lines: LyricsLine[], before: number): LyricsLine | null {
  for (let i = before - 1; i >= 0; i--) {
    if (!isGap(lines[i]!)) return lines[i]!;
  }
  return null;
}

// Before the first line or during an instrumental gap there is no current line,
// only the one coming up.
export function lyricWindow(lines: LyricsLine[], index: number): LyricWindow {
  const line = index >= 0 ? lines[index] : undefined;
  if (!line || isGap(line)) {
    return { previous: index > 0 ? previousSung(lines, index) : null, current: null, upcoming: nextSung(lines, index + 1) };
  }
  return { previous: previousSung(lines, index), current: line, upcoming: nextSung(lines, index + 1) };
}

// Null means the band shows lyric lines instead of a message.
export function lyricsBandMessage(state: LyricsBandState): string | null {
  if (state.kind === "loading") return "Finding lyrics...";
  if (state.kind === "catalog") return "Lyrics are for library songs";
  if (state.kind === "failed") return "Couldn't reach LRCLIB";
  switch (state.reply.status) {
    case "none":
      return "No lyrics found for this song";
    case "offline":
      return "Lyrics need online mode the first time a song plays";
    case "unavailable":
      return "Couldn't reach LRCLIB";
    default:
      return state.reply.lines.length === 0 ? "No lyrics found for this song" : null;
  }
}

// States that stay put for the whole song shrink to one line; loading does not,
// so the band never jumps when lyrics arrive.
export function isSlimLyricsState(state: LyricsBandState): boolean {
  if (state.kind === "catalog") return true;
  if (state.kind !== "reply") return false;
  return state.reply.status === "none" || (state.reply.status !== "offline" && state.reply.status !== "unavailable" && state.reply.lines.length === 0);
}

export function canRetryLyrics(state: LyricsBandState): boolean {
  return state.kind === "failed" || (state.kind === "reply" && state.reply.status === "unavailable");
}

// Only a cached answer for a library song can be corrected; loading, offline and
// outage states have nothing stored yet.
export function canFixLyrics(state: LyricsBandState): boolean {
  if (state.kind !== "reply") return false;
  const { status } = state.reply;
  return status === "synced" || status === "plain" || status === "none";
}

export function formatLyricsLength(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export const LYRICS_OFFSET_STEP_MS = 500;
const LYRICS_OFFSET_MAX_MS = 30_000;

// Positive shows each line later, matching activeLyricIndex's timeMs + offsetMs.
export function stepLyricsOffset(offsetMs: number, direction: 1 | -1): number {
  const next = offsetMs + direction * LYRICS_OFFSET_STEP_MS;
  return Math.max(-LYRICS_OFFSET_MAX_MS, Math.min(LYRICS_OFFSET_MAX_MS, next));
}

export function formatLyricsOffset(offsetMs: number): string {
  const seconds = (Math.abs(offsetMs) / 1000).toFixed(1);
  if (offsetMs === 0) return "0.0s";
  return `${offsetMs > 0 ? "+" : "-"}${seconds}s`;
}

export function parseLyricsLanguages(raw: string | null): LyricsLanguages {
  if (!raw) return { ...DEFAULT_LYRICS_LANGUAGES };
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return { ...DEFAULT_LYRICS_LANGUAGES };
    const record = value as Record<string, unknown>;
    const japanese = record.japanese !== false;
    const romaji = record.romaji !== false;
    return japanese || romaji ? { japanese, romaji } : { ...DEFAULT_LYRICS_LANGUAGES };
  } catch {
    return { ...DEFAULT_LYRICS_LANGUAGES };
  }
}

export function toggleLyricsLanguage(languages: LyricsLanguages, key: keyof LyricsLanguages): LyricsLanguages {
  const next = { ...languages, [key]: !languages[key] };
  return next.japanese || next.romaji ? next : languages;
}

// Offline and outage replies are not kept, so coming back to the song tries again.
export function shouldKeepLyrics(reply: LyricsReply): boolean {
  return reply.status === "synced" || reply.status === "plain" || reply.status === "none";
}

export const LYRICS_LENGTH_WAIT_MS = 10_000;

// The server keeps the version it picks on a song's first request, so the clip
// length is worth waiting for; a clip that never reports one is fetched without.
export function lyricsFetchLength(duration: number | null, waitedMs: number): number | null | "wait" {
  if (duration !== null && duration > 0) return duration;
  return waitedMs >= LYRICS_LENGTH_WAIT_MS ? null : "wait";
}
