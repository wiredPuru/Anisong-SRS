import type { PartyHostState } from "~/composables/usePartyHost";

/** Who has buzzed and is waiting on the host, whoever is answering first. */
export function buzzLine({ buzz }: Pick<PartyHostState, "buzz">): number[] {
  return buzz.playerId === null ? [] : [buzz.playerId, ...buzz.waiting];
}

type BuzzState = Pick<PartyHostState, "buzz" | "phase" | "coolingDown"> & { buzzLocks?: number[] };

/** Everyone with a buzz, a wrong answer or a wait that a reset would clear. */
function heldBuzzers({ buzz, phase, coolingDown, buzzLocks = [] }: BuzzState): number[] {
  return phase === "guessing" ? [...buzzLine({ buzz }), ...buzz.lockedOut, ...coolingDown, ...buzzLocks] : [];
}

/** Whether a buzz on the current song is there to clear, so everyone could buzz again. */
export const buzzersUsed = (state: BuzzState): boolean => heldBuzzers(state).length > 0;

/** Whether this player has one to clear, so they alone could buzz again. */
export const buzzerHeld = (state: BuzzState, id: number): boolean => heldBuzzers(state).includes(id);

/** The players with those who buzzed on top, in the order they did; everyone else stays put. */
export function buzzedFirst<T extends { id: number }>(players: readonly T[], buzzed: readonly number[]): T[] {
  const line = buzzed.flatMap((id) => players.find((player) => player.id === id) ?? []);
  return [...line, ...players.filter((player) => !buzzed.includes(player.id))];
}
