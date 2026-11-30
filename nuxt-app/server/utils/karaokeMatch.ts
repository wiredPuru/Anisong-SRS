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

// Slot numbers are never compared: kara.moe numbers themes its own way, as
// AnisongDB did against AnimeThemes (60a).
export function pickKaraoke(records: KaramoeRecord[], target: KaraokeTarget): KaramoeRecord | null {
  if (target.slotType === null) return null;
  const wanted = new Set(target.titles.map(foldTitle).filter((title) => title !== ""));
  if (!wanted.size) return null;
  const matches = records.filter(
    (record) =>
      record.lyricsFile !== null &&
      record.aniListIds.includes(target.aniListId) &&
      record.songTypes.includes(target.slotType!) &&
      record.titles.some((title) => wanted.has(foldTitle(title))),
  );
  const clip = target.clipDurationSec !== undefined && target.clipDurationSec > 0 ? target.clipDurationSec : null;
  if (clip === null) return matches[0] ?? null;
  const distance = (record: KaramoeRecord) => (record.durationSec === null ? Infinity : Math.abs(record.durationSec - clip));
  return matches.reduce<KaramoeRecord | null>((best, record) => (best === null || distance(record) < distance(best) ? record : best), null);
}
