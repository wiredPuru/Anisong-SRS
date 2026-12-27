// Client copy of server/utils/scanLevels.ts's ScanLevel.
export const SCAN_LEVELS = ["easy", "medium", "hard"] as const;
export type PartyScanLevel = (typeof SCAN_LEVELS)[number];

export const SCAN_LEVEL_LABELS: Record<PartyScanLevel, { name: string; shows: string }> = {
  easy: { name: "Easy", shows: "the 500 most popular shows" },
  medium: { name: "Medium", shows: "the next 500" },
  hard: { name: "Hard", shows: "every other show" },
};

export function toggleScanLevel(levels: readonly PartyScanLevel[], level: PartyScanLevel): PartyScanLevel[] {
  return SCAN_LEVELS.filter((entry) => (entry === level ? !levels.includes(entry) : levels.includes(entry)));
}

/** "Medium and Hard shows only", for beside the auto-scan switch. */
export function scanLevelsSummary(levels: readonly PartyScanLevel[]): string {
  if (!levels.length) return "no difficulty is ticked in Settings, so nothing is scanned";
  if (levels.length === SCAN_LEVELS.length) return "every difficulty";
  return `${levels.map((level) => SCAN_LEVEL_LABELS[level].name).join(" and ")} shows only`;
}
