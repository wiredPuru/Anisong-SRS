import type { PartyHostState } from "~/composables/usePartyHost";

/** Names the special round a song belongs to, and who looted it. */
export function roundTag(item: Pick<PartyHostState["queue"][number], "specialRound" | "lootOwner">): string | null {
  if (item.specialRound === "team") return "Team round";
  if (item.specialRound === "loot") return item.lootOwner ? `Loot round · ${item.lootOwner}'s card` : "Loot round";
  return null;
}
