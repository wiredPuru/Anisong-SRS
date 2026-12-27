import type { PartyHostState } from "~/composables/usePartyHost";

/** Who has buzzed and is waiting on the host, whoever is answering first. */
export function buzzLine({ buzz }: Pick<PartyHostState, "buzz">): number[] {
  return buzz.playerId === null ? [] : [buzz.playerId, ...buzz.waiting];
}

/** Whether a buzz on the current song is there to clear, so everyone could buzz again. */
export function buzzersUsed({ buzz, phase }: Pick<PartyHostState, "buzz" | "phase">): boolean {
  return phase === "guessing" && (buzz.playerId !== null || buzz.waiting.length > 0 || buzz.lockedOut.length > 0);
}

/** The players with those who buzzed on top, in the order they did; everyone else stays put. */
export function buzzedFirst<T extends { id: number }>(players: readonly T[], buzzed: readonly number[]): T[] {
  const line = buzzed.flatMap((id) => players.find((player) => player.id === id) ?? []);
  return [...line, ...players.filter((player) => !buzzed.includes(player.id))];
}
