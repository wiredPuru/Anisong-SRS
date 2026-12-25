export interface LyricSyllable {
  text: string;
  startMs: number;
  durationMs: number;
}

export interface LyricsLine {
  timeMs: number | null;
  japanese: string | null;
  romaji: string | null;
  syllables: LyricSyllable[] | null;
}

export type LyricsSource = "lrclib" | "karamoe";

export interface LyricsReply {
  songId: number;
  status: "synced" | "plain" | "none" | "offline" | "unavailable";
  source: LyricsSource;
  lrclibId: number | null;
  karamoeKid: string | null;
  durationSec: number | null;
  offsetMs: number;
  lines: LyricsLine[];
}

export type VersionsStatus = "ok" | "offline" | "unavailable";

export type LyricsVersion =
  | {
      source: "lrclib";
      lrclibId: number;
      trackName: string;
      artistName: string;
      durationSec: number;
      synced: boolean;
      japanese: boolean;
      titleMatch: boolean;
    }
  | {
      source: "karamoe";
      karamoeKid: string;
      trackName: string;
      artistName: string;
      durationSec: number | null;
      titleMatch: boolean;
    };

export interface LyricsVersionsReply {
  songId: number;
  lrclibStatus: VersionsStatus;
  karamoeStatus: VersionsStatus;
  currentSource: LyricsSource | null;
  currentLrclibId: number | null;
  currentKaramoeKid: string | null;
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

export function formatLyricsLength(seconds: number | null): string {
  if (seconds === null) return "-:--";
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

export type LyricsPlacement = "band" | "video";
export type LyricsBandMode = "full" | "slim" | "none";

export function parseLyricsPlacement(raw: string | null): LyricsPlacement {
  return raw === "video" ? "video" : "band";
}

// With lyrics on the picture the band keeps only what the overlay cannot show:
// untimed text in full, and one-line notes for songs with nothing to sing along to.
export function lyricsBandMode(state: LyricsBandState, placement: LyricsPlacement): LyricsBandMode {
  if (placement === "band") return isSlimLyricsState(state) ? "slim" : "full";
  if (state.kind === "loading") return "none";
  if (state.kind !== "reply") return "slim";
  const { status, lines } = state.reply;
  if ((status === "synced" || status === "plain") && lines.length > 0) return status === "synced" ? "none" : "full";
  return "slim";
}

export const LYRIC_SWEEP_CAP_MS = 8_000;
export const LYRIC_SWEEP_LAST_MS = 5_000;

// A line is sung from its stamp to the next one (a gap line included), but a long
// instrumental after it should not stretch the fill, hence the cap.
export function lyricSweepFraction(lines: LyricsLine[], index: number, timeMs: number, offsetMs: number): number {
  const stamp = index >= 0 ? lines[index]?.timeMs : null;
  if (stamp === null || stamp === undefined) return 0;
  const start = stamp + offsetMs;
  if (timeMs < start) return 0;
  const next = lines[index + 1]?.timeMs;
  const end = next === null || next === undefined ? start + LYRIC_SWEEP_LAST_MS : Math.min(next + offsetMs, start + LYRIC_SWEEP_CAP_MS);
  if (end <= start) return 1;
  return Math.min(1, (timeMs - start) / (end - start));
}

// Fractions of the line's rendered width (0-1) that a syllable covers.
export interface SyllableEdge {
  start: number;
  end: number;
}

// Syllables render trimmed with one space between them where the source had
// whitespace, the same text the line's romaji collapses to.
export function syllableSpaceAfter(syllables: LyricSyllable[], index: number): boolean {
  const next = syllables[index + 1];
  if (!next) return false;
  return /\s$/.test(syllables[index]!.text) || /^\s/.test(next.text);
}

export function syllableDisplayText(syllable: LyricSyllable): string {
  return syllable.text.trim().replace(/\s+/g, " ");
}

// A stand-in until the spans are measured, so a line's first frame is never
// blank or full.
export function characterEdges(syllables: LyricSyllable[]): SyllableEdge[] {
  const widths = syllables.map((syllable) => syllableDisplayText(syllable).length);
  const spaces = syllables.map((_, index) => (syllableSpaceAfter(syllables, index) ? 1 : 0));
  const total = widths.reduce((sum, width, index) => sum + width + spaces[index]!, 0);
  if (total === 0) return syllables.map(() => ({ start: 0, end: 0 }));
  const edges: SyllableEdge[] = [];
  let at = 0;
  syllables.forEach((_, index) => {
    const start = at / total;
    at += widths[index]!;
    edges.push({ start, end: index === syllables.length - 1 ? 1 : at / total });
    at += spaces[index]!;
  });
  return edges;
}

// Between syllables the fill holds at the end of the last one sung; a space is
// jumped, never swept.
export function syllableSweepFraction(syllables: LyricSyllable[], edges: SyllableEdge[], timeMs: number, offsetMs: number): number {
  if (syllables.length === 0) return 0;
  const bounds = edges.length >= syllables.length ? edges : characterEdges(syllables);
  const t = timeMs - offsetMs;
  for (let i = syllables.length - 1; i >= 0; i--) {
    const syllable = syllables[i]!;
    if (t < syllable.startMs) continue;
    const end = syllable.startMs + syllable.durationMs;
    if (t >= end) return i === syllables.length - 1 ? 1 : bounds[i]!.end;
    const edge = bounds[i]!;
    return edge.start + ((t - syllable.startMs) / syllable.durationMs) * (edge.end - edge.start);
  }
  return 0;
}

// kara.moe lines sweep by syllable against their measured edges; LRCLIB lines
// sweep the whole line.
export function karaokeSweepFraction(lines: LyricsLine[], index: number, timeMs: number, offsetMs: number, edges: SyllableEdge[]): number {
  const syllables = index >= 0 ? lines[index]?.syllables : null;
  if (!syllables?.length) return lyricSweepFraction(lines, index, timeMs, offsetMs);
  return syllableSweepFraction(syllables, edges, timeMs, offsetMs);
}
