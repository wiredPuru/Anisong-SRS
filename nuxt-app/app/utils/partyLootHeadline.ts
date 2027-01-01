import type { LootBags } from "~/composables/usePartyLootRound";
import type { PartyLootStatus } from "~/composables/usePartyHost";
import { clockLabel } from "./partyVideoCopy";

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export const lootCollected = (round: LootBags | null): number => round?.players.reduce((sum, { bag }) => sum + bag.length, 0) ?? 0;

/** Where a looting round is, in one line. */
export function lootHeadline({ phase, found, wanted }: PartyLootStatus, round: LootBags | null): string {
  if (phase === "preparing") return `Finding songs: ${found} of ${wanted}`;
  if (phase === "ready") return found ? `${count(found, "mystery card")} ready` : "No songs";
  const collected = `${count(lootCollected(round), "song")} collected`;
  if (phase === "over") return `Time's up: ${collected}`;
  return `${clockLabel(round?.msLeft == null ? null : Math.ceil(round.msLeft / 1000))} left, ${collected}`;
}
