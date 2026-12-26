import { pickWeighted } from "./weightedPick.ts";

export const ENDLESS_TIERS = ["veryEasy", "easy", "medium", "hard"] as const;
export type EndlessTier = (typeof ENDLESS_TIERS)[number];
/** Relative weights of the ticked difficulties; one that is not ticked is absent. */
export type DifficultyWeights = Partial<Record<EndlessTier, number>>;

export function tickedTiers(weights: DifficultyWeights): EndlessTier[] {
  return ENDLESS_TIERS.filter((tier) => (weights[tier] ?? 0) > 0);
}

export function pickTier(weights: DifficultyWeights, available: ReadonlySet<EndlessTier>, random: () => number = Math.random): EndlessTier | null {
  return pickWeighted(weights, ENDLESS_TIERS, available, random);
}

/** Null is Random. A weight of 0 counts as not ticked. */
export function parseDifficulties(value: unknown, outsideLibrary: boolean): { difficulties: DifficultyWeights | null } | { error: string } {
  if (value === null) return { difficulties: null };
  if (typeof value !== "object" || Array.isArray(value)) return { error: "difficulties must be an object of amounts, or null for random" };
  const given = value as Record<string, unknown>;
  if (Object.keys(given).some((key) => !ENDLESS_TIERS.includes(key as EndlessTier))) return { error: "difficulties can only name veryEasy, easy, medium and hard" };
  const difficulties: DifficultyWeights = {};
  for (const tier of ENDLESS_TIERS) {
    const weight = given[tier];
    if (weight === undefined || weight === 0) continue;
    if (!Number.isInteger(weight) || (weight as number) < 0 || (weight as number) > 100) return { error: "difficulty amounts must be whole numbers from 0 to 100" };
    difficulties[tier] = weight as number;
  }
  if (!tickedTiers(difficulties).length) return { error: "difficulties needs at least one amount above 0" };
  if (difficulties.veryEasy && !outsideLibrary) return { error: "veryEasy is only for songs outside your library" };
  return { difficulties };
}
