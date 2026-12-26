export const ENDLESS_TIERS = ["veryEasy", "easy", "medium", "hard"] as const;
export type PartyEndlessTier = (typeof ENDLESS_TIERS)[number];
/** An amount per ticked difficulty; null is Random. */
export type PartyDifficulties = Partial<Record<PartyEndlessTier, number>> | null;

export const TIER_LABELS: Record<PartyEndlessTier, string> = { veryEasy: "Very easy", easy: "Easy", medium: "Medium", hard: "Hard" };
export const DEFAULT_AMOUNT = 50;

export function tickedTiers(difficulties: PartyDifficulties): PartyEndlessTier[] {
  return ENDLESS_TIERS.filter((tier) => (difficulties?.[tier] ?? 0) > 0);
}

/** Ticks or unticks a difficulty. A new one starts at the average amount, so an even mix stays even; the last one cannot be unticked. */
export function toggleTier(difficulties: PartyDifficulties, tier: PartyEndlessTier): PartyDifficulties {
  const ticked = tickedTiers(difficulties);
  if (!difficulties || !ticked.length) return { [tier]: DEFAULT_AMOUNT };
  if (ticked.includes(tier)) {
    if (ticked.length === 1) return difficulties;
    const { [tier]: _dropped, ...rest } = difficulties;
    return rest;
  }
  const total = ticked.reduce((sum, entry) => sum + difficulties[entry]!, 0);
  return { ...difficulties, [tier]: Math.max(1, Math.round(total / ticked.length)) };
}

/** A typed amount, or null when it is not a whole number from 1 to 100. */
export function parseAmount(text: string): number | null {
  const amount = Number(text);
  return text.trim() !== "" && Number.isInteger(amount) && amount >= 1 && amount <= 100 ? amount : null;
}

export function tierShare(difficulties: PartyDifficulties, tier: PartyEndlessTier): number {
  const total = tickedTiers(difficulties).reduce((sum, entry) => sum + difficulties![entry]!, 0);
  return total ? Math.round(((difficulties?.[tier] ?? 0) / total) * 100) : 0;
}

/** Library songs store no guess rate, so Very easy has nothing to go on there. */
export function forLibrary(difficulties: PartyDifficulties): PartyDifficulties {
  if (!difficulties?.veryEasy) return difficulties;
  const { veryEasy, ...rest } = difficulties;
  return tickedTiers(rest).length ? rest : { easy: veryEasy };
}

/** What the host reads when a ticked difficulty has nothing left to add. */
export function dryTiersNote(dryTiers: readonly PartyEndlessTier[], difficulties: PartyDifficulties): string | null {
  if (!dryTiers.length) return null;
  const names = dryTiers.map((tier) => TIER_LABELS[tier]).join(" or ");
  const allDry = tickedTiers(difficulties).every((tier) => dryTiers.includes(tier));
  return allDry ? `No ${names} songs left to add.` : `No ${names} songs left to add, so the other difficulties fill in.`;
}
