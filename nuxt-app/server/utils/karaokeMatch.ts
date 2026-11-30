import type { KaramoeRecord } from "../lib/karamoe.ts";
import { normalizeTitle } from "./lyrics.ts";
import type { ThemeSlotType } from "./themeSlot.ts";

export interface KaraokeTarget {
  aniListId: number;
  slotType: ThemeSlotType | null;
  titles: string[];
  clipDurationSec?: number;
}

// kara.moe writes "Tanjirô" where AnisongDB writes "Tanjirou", so Latin accents
// and long-vowel spellings fold together. Only U+0300-036F is stripped, which
// leaves kana dakuten (U+3099/309A) alone.
export function foldTitle(text: string): string {
  return normalizeTitle(text.normalize("NFKD").replace(/[̀-ͯ]/g, ""))
    .replace(/ou/g, "o")
    .replace(/uu/g, "u");
}

function wantedTitles(titles: string[]): Set<string> {
  return new Set(titles.map(foldTitle).filter((title) => title !== ""));
}

// Slot numbers are never compared: kara.moe numbers themes its own way, as
// AnisongDB did against AnimeThemes (60a).
function isFullMatch(record: KaramoeRecord, target: KaraokeTarget, wanted: Set<string>): boolean {
  return (
    target.slotType !== null &&
    record.aniListIds.includes(target.aniListId) &&
    record.songTypes.includes(target.slotType) &&
    record.titles.some((title) => wanted.has(foldTitle(title)))
  );
}

function clipLength(target: KaraokeTarget): number | null {
  return target.clipDurationSec !== undefined && target.clipDurationSec > 0 ? target.clipDurationSec : null;
}

function lengthDistance(record: KaramoeRecord, clip: number): number {
  return record.durationSec === null ? Infinity : Math.abs(record.durationSec - clip);
}

export function pickKaraoke(records: KaramoeRecord[], target: KaraokeTarget): KaramoeRecord | null {
  const wanted = wantedTitles(target.titles);
  if (!wanted.size) return null;
  const matches = records.filter((record) => record.lyricsFile !== null && isFullMatch(record, target, wanted));
  const clip = clipLength(target);
  if (clip === null) return matches[0] ?? null;
  return matches.reduce<KaramoeRecord | null>(
    (best, record) => (best === null || lengthDistance(record, clip) < lengthDistance(best, clip) ? record : best),
    null,
  );
}

export interface RankedKaraoke {
  record: KaramoeRecord;
  titleMatch: boolean;
}

// The Fix list (131c): every karaoke filed under the song's anime, a type or
// title mismatch kept but last, since a karaoke of another show never fits.
export function rankKaraokeVersions(records: KaramoeRecord[], target: KaraokeTarget): RankedKaraoke[] {
  const wanted = wantedTitles(target.titles);
  const clip = clipLength(target);
  const ranked = records
    .filter((record) => record.lyricsFile !== null && record.aniListIds.includes(target.aniListId))
    .map((record, order) => ({ record, order, titleMatch: wanted.size > 0 && isFullMatch(record, target, wanted) }));
  ranked.sort((a, b) => {
    if (a.titleMatch !== b.titleMatch) return Number(b.titleMatch) - Number(a.titleMatch);
    if (clip !== null) {
      const distA = lengthDistance(a.record, clip);
      const distB = lengthDistance(b.record, clip);
      if (distA !== distB) return distA === Infinity ? 1 : distB === Infinity ? -1 : distA - distB;
    }
    return a.order - b.order;
  });
  return ranked.map(({ record, titleMatch }) => ({ record, titleMatch }));
}
