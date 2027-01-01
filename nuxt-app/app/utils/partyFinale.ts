import type { PartySummary } from "~/composables/usePartyDisplay";

const FIRST_MS = 700;
const STEP_MS = 550;
/** However many players there are, everyone below the top three is in by this long. */
const LOWER_MS = 7000;
const TOP_THREE_MS = 1100;
const WINNER_MS = 1900;

export interface Finale {
  /** When each place lands, by rank. */
  at: Record<number, number>;
  /** Null when nobody has a point: then nobody wins. */
  winnerAt: number | null;
  /** When the last place has landed. */
  done: number;
}

/** Places land from last to first, ties together, with a longer wait before the top three. */
export function finaleTimes(standings: readonly Pick<PartySummary["standings"][number], "rank" | "score">[]): Finale {
  const won = (standings[0]?.score ?? 0) > 0;
  const ranks = [...new Set(standings.map((row) => row.rank))].sort((a, b) => b - a);
  const step = Math.min(STEP_MS, LOWER_MS / Math.max(1, ranks.filter((rank) => rank > 3).length));
  const at: Record<number, number> = {};
  let time = FIRST_MS;
  ranks.forEach((rank, i) => {
    if (i > 0) time += won && rank === 1 ? WINNER_MS : won && rank <= 3 ? TOP_THREE_MS : step;
    at[rank] = Math.round(time);
  });
  return { at, winnerAt: won ? at[1]! : null, done: Math.round(time) };
}
