import type { LootBags, LootSetup } from "~/composables/usePartyLootRound";
import type { PartyLootStatus } from "~/composables/usePartyHost";
import { clockLabel } from "./partyVideoCopy";

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export const lootCollected = (round: LootBags | null): number => round?.players.reduce((sum, { bag }) => sum + bag.length, 0) ?? 0;

/** What a round is set to, in one line. */
export function lootSettings({ titles, towers, carry, seconds, bonus }: Omit<LootSetup, "songs">): string {
  const standing = Math.min(towers, Math.floor(titles / 5));
  return [count(titles, "song"), standing ? count(standing, "tower") : "no towers", `${carry} per player`, clockLabel(seconds), bonus ? `+${bonus} for your own card` : "no own card bonus"].join(", ");
}

/** Where a looting round is, in one line. */
export function lootHeadline({ phase, found, wanted }: PartyLootStatus, round: LootBags | null): string {
  if (phase === "preparing") return `Finding songs: ${found} of ${wanted}`;
  if (phase === "ready") return found ? `${count(found, "mystery card")} ready` : "No songs";
  const collected = `${count(lootCollected(round), "song")} collected`;
  if (phase === "over") return `Time's up: ${collected}`;
  return `${clockLabel(round?.msLeft == null ? null : Math.ceil(round.msLeft / 1000))} left, ${collected}`;
}
