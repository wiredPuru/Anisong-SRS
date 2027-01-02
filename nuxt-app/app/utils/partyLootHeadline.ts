import type { LootBags, LootSetup } from "~/composables/usePartyLootRound";
import type { PartyLootStatus } from "~/composables/usePartyHost";
import { clockLabel } from "./partyVideoCopy";

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export const lootCollected = (round: LootBags | null): number => round?.players.reduce((sum, { bag }) => sum + bag.length, 0) ?? 0;

/** How many songs a quiz of `limit` takes from each bag, one from each in turn. 0 takes everything. */
export function quizShares(limit: number, bags: readonly number[]): number[] {
  const shares = bags.map(() => 0);
  let left = limit || Infinity;
  for (let given = true; given && left > 0; ) {
    given = false;
    for (const [at, size] of bags.entries()) {
      if (left <= 0 || shares[at]! >= size) continue;
      shares[at]! += 1;
      left -= 1;
      given = true;
    }
  }
  return shares;
}

/** How the quiz shares out the bags, in words. */
export function quizShareNote(limit: number, bags: readonly number[]): string {
  const total = bags.reduce((sum, size) => sum + size, 0);
  if (!limit || limit >= total) return `All ${count(total, "song")} would play.`;
  const shares = quizShares(limit, bags.filter(Boolean));
  const [least, most] = [Math.min(...shares), Math.max(...shares)];
  return `${limit} of ${count(total, "song")} would play: ${least === most ? least : `${least} to ${most}`} from each player.`;
}

/** What a round is set to, in one line. */
export function lootSettings({ titles, towers, carry, seconds, bonus, quiz }: Omit<LootSetup, "songs">): string {
  const standing = Math.min(towers, Math.floor(titles / 5));
  return [count(titles, "song"), standing ? count(standing, "tower") : "no towers", `${carry} per player`, ...(quiz ? [`quiz of ${quiz}`] : []), clockLabel(seconds), bonus ? `+${bonus} for your own card` : "no own card bonus"].join(", ");
}

/** Where a looting round is, in one line. */
export function lootHeadline({ phase, found, wanted }: PartyLootStatus, round: LootBags | null): string {
  if (phase === "preparing") return `Finding songs: ${found} of ${wanted}`;
  if (phase === "ready") return found ? `${count(found, "mystery card")} ready` : "No songs";
  const collected = `${count(lootCollected(round), "song")} collected`;
  if (phase === "over") return `Time's up: ${collected}`;
  return `${clockLabel(round?.msLeft == null ? null : Math.ceil(round.msLeft / 1000))} left, ${collected}`;
}
