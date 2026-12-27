import type { RankBand } from "./partyCatalogGrid.ts";
import type { EndlessTier } from "./difficultyMix.ts";

/** How well known a show is: AniList's top 500, 501-1000, or everything else. */
export const SCAN_LEVELS = ["easy", "medium", "hard"] as const;
export type ScanLevel = (typeof SCAN_LEVELS)[number];
/** Most people know an easy show without reading its title card. */
export const DEFAULT_SCAN_LEVELS: ScanLevel[] = ["medium", "hard"];

export const LEVEL_OF_BAND: Record<RankBand, ScanLevel> = { top500: "easy", top1000: "medium", rest: "hard" };

export const levelOfTier = (tier: EndlessTier): ScanLevel => (tier === "veryEasy" ? "easy" : tier);

/** Known levels in a fixed order without repeats, or null for anything else. */
export function parseScanLevels(value: unknown): ScanLevel[] | null {
  if (!Array.isArray(value) || value.some((level) => !SCAN_LEVELS.includes(level))) return null;
  return SCAN_LEVELS.filter((level) => value.includes(level));
}
