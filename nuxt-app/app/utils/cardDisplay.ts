interface CardSources {
  localVideoPath: string | null;
  localAudioPath: string | null;
  animethemesVideoUrl: string | null;
  animethemesAudioUrl: string | null;
}

const DAY_MS = 86_400_000;

/**
 * "Today" for anything due now or earlier, otherwise a relative day count.
 * Compared at day granularity so a card due in a few hours still reads "Today"
 * rather than "in 0d".
 */
/** Study days from now until the card's own, which begins at `hour`; 0 or less is due. */
function daysUntilDue(card: { nextReviewAt: string }, hour: number): number {
  const dayOf = (at: Date) => Date.UTC(at.getFullYear(), at.getMonth(), at.getDate() - (at.getHours() < hour ? 1 : 0)) / DAY_MS;
  return dayOf(new Date(card.nextReviewAt)) - dayOf(new Date());
}

export function dueLabel(card: { nextReviewAt: string }, dayStartHour: number): string {
  const days = daysUntilDue(card, dayStartHour);
  if (!Number.isFinite(days)) return "-";
  return days <= 0 ? "Today" : `in ${days}d`;
}

export function isDueNow(card: { nextReviewAt: string }, dayStartHour: number): boolean {
  return daysUntilDue(card, dayStartHour) <= 0;
}

/**
 * Compact chips for the table's narrow Sources column. Local wins over remote
 * for a kind the card has both ways, since local is what actually plays; a
 * trailing `*` marks a remote-only kind.
 */
export function compactSourceBadges(card: CardSources): string[] {
  const badges: string[] = [];
  if (card.localVideoPath) badges.push("VID");
  else if (card.animethemesVideoUrl) badges.push("VID*");
  if (card.localAudioPath) badges.push("AUD");
  else if (card.animethemesAudioUrl) badges.push("AUD*");
  return badges;
}

/** Full-wording source list for the inspector, which has room for it. */
export function sourceBadges(card: CardSources): string[] {
  const badges: string[] = [];
  if (card.localVideoPath) badges.push("Local video");
  if (card.localAudioPath) badges.push("Local audio");
  if (card.animethemesVideoUrl) badges.push("Remote video");
  if (card.animethemesAudioUrl) badges.push("Remote audio");
  return badges;
}
