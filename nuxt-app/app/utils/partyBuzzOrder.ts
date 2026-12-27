import type { PartyHostState } from "~/composables/usePartyHost";

/** Who has buzzed and is waiting on the host, whoever is answering first. */
export function buzzLine({ buzz }: Pick<PartyHostState, "buzz">): number[] {
  return buzz.playerId === null ? [] : [buzz.playerId, ...buzz.waiting];
}

/** The players with those who buzzed on top, in the order they did; everyone else stays put. */
export function buzzedFirst<T extends { id: number }>(players: readonly T[], buzzed: readonly number[]): T[] {
  const line = buzzed.flatMap((id) => players.find((player) => player.id === id) ?? []);
  return [...line, ...players.filter((player) => !buzzed.includes(player.id))];
}
