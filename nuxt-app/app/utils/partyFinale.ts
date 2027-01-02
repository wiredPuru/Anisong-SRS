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

const WINNER_SIZE = 6.1;
const SMALLEST_WINNER = 2.4;
/** What the winners may take of the screen, in the finale's own units of about a hundredth of its width. */
const WINNERS_WIDE = 38;
const WINNERS_TALL = 20;
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}]/u;

/** The winners' text size: smaller for a long name, or when several share first place. */
export function winnerSize(names: readonly string[]): number {
  const widest = Math.max(1, ...names.map((name) => [...name].reduce((sum, char) => sum + (WIDE.test(char) ? 1 : 0.62), 0)));
  return Math.max(SMALLEST_WINNER, Math.min(WINNER_SIZE, WINNERS_WIDE / widest, WINNERS_TALL / Math.max(1, names.length) / 1.2));
}
