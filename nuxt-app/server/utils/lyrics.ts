export interface LyricsCandidate {
  id: number;
  trackName: string;
  duration: number;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
}

export interface LrcLine {
  timeMs: number;
  text: string;
}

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

const STAMP = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/;
const JAPANESE = /[぀-ヿ㐀-䶿一-鿿ｦ-ﾟ]/;

function fractionMs(digits: string | undefined): number {
  if (!digits) return 0;
  return Number(digits.padEnd(3, "0"));
}

// A line may carry several stamps when a chorus repeats ("[00:10.00][01:20.00]text").
export function parseLrc(text: string): LrcLine[] {
  const lines: LrcLine[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let rest = raw.trim();
    const times: number[] = [];
    let match = STAMP.exec(rest);
    while (match) {
      const seconds = Number(match[2]);
      if (seconds < 60) times.push((Number(match[1]) * 60 + seconds) * 1000 + fractionMs(match[3]));
      rest = rest.slice(match[0].length);
      match = STAMP.exec(rest);
    }
    const lineText = rest.trim();
    for (const timeMs of times) lines.push({ timeMs, text: lineText });
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs);
}

export function hasJapanese(text: string): boolean {
  return JAPANESE.test(text);
}

export function normalizeTitle(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");
}

// LRCLIB names vary ("紅蓮華 (TV Size)", "gurenge"), so containment either way counts.
export function titleMatches(trackName: string, titles: string[]): boolean {
  const track = normalizeTitle(trackName);
  if (!track) return false;
  return titles.some((title) => {
    const wanted = normalizeTitle(title);
    return wanted !== "" && (track.includes(wanted) || wanted.includes(track));
  });
}

function isSynced(candidate: LyricsCandidate): boolean {
  return !!candidate.syncedLyrics && parseLrc(candidate.syncedLyrics).some((line) => line.text !== "");
}

function lyricText(candidate: LyricsCandidate): string {
  return (isSynced(candidate) ? candidate.syncedLyrics : candidate.plainLyrics) ?? "";
}

export interface RankedLyricsVersion<T extends LyricsCandidate = LyricsCandidate> {
  candidate: T;
  titleMatch: boolean;
  synced: boolean;
  japanese: boolean;
}

// Every usable version in pick order; a title mismatch is kept, last, because a
// strict title match is one reason a song gets a bad match or none at all.
export function rankLyricsVersions<T extends LyricsCandidate>(
  candidates: T[],
  titles: string[],
  clipDurationSec?: number,
): RankedLyricsVersion<T>[] {
  const usable = candidates
    .filter((c) => !c.instrumental)
    .filter((c) => isSynced(c) || (c.plainLyrics ?? "").trim() !== "")
    .map((candidate, order) => ({
      candidate,
      order,
      titleMatch: titleMatches(candidate.trackName, titles),
      synced: isSynced(candidate),
      japanese: hasJapanese(lyricText(candidate)),
    }));
  const clip = clipDurationSec !== undefined && clipDurationSec > 0 ? clipDurationSec : null;
  usable.sort(
    (a, b) =>
      Number(b.titleMatch) - Number(a.titleMatch) ||
      Number(b.synced) - Number(a.synced) ||
      Number(b.japanese) - Number(a.japanese) ||
      (clip === null ? 0 : Math.abs(a.candidate.duration - clip) - Math.abs(b.candidate.duration - clip)) ||
      a.order - b.order,
  );
  return usable.map(({ candidate, titleMatch, synced, japanese }) => ({ candidate, titleMatch, synced, japanese }));
}

export function pickLyricsVersion<T extends LyricsCandidate>(
  candidates: T[],
  titles: string[],
  clipDurationSec?: number,
): T | null {
  const best = rankLyricsVersions(candidates, titles, clipDurationSec)[0];
  return best?.titleMatch ? best.candidate : null;
}

function trimBlankEnds<T extends { text: string }>(lines: T[]): T[] {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]!.text === "") start++;
  while (end > start && lines[end - 1]!.text === "") end--;
  return lines.slice(start, end);
}

// Japanese versions get romaji per line; a romaji-only version is shown as sent.
export async function buildLyricsLines(
  version: Pick<LyricsCandidate, "syncedLyrics" | "plainLyrics">,
  toRomaji: (text: string) => Promise<string | null>,
): Promise<{ synced: boolean; lines: LyricsLine[] }> {
  const timed = version.syncedLyrics ? parseLrc(version.syncedLyrics) : [];
  const synced = timed.some((line) => line.text !== "");
  const source: { timeMs: number | null; text: string }[] = synced
    ? timed
    : trimBlankEnds((version.plainLyrics ?? "").split(/\r?\n/).map((text) => ({ timeMs: null, text: text.trim() })));
  const japanese = source.some((line) => hasJapanese(line.text));
  const lines: LyricsLine[] = [];
  for (const line of source) {
    if (line.text === "") {
      lines.push({ timeMs: line.timeMs, japanese: null, romaji: null, syllables: null });
    } else if (japanese) {
      lines.push({ timeMs: line.timeMs, japanese: line.text, romaji: await toRomaji(line.text), syllables: null });
    } else {
      lines.push({ timeMs: line.timeMs, japanese: null, romaji: line.text, syllables: null });
    }
  }
  return { synced, lines };
}
