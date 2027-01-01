import type { PartyHostState } from "~/composables/usePartyHost";

/** Who has buzzed and is waiting on the host, whoever is answering first. */
export function buzzLine({ buzz }: Pick<PartyHostState, "buzz">): number[] {
  return buzz.playerId === null ? [] : [buzz.playerId, ...buzz.waiting];
}

type BuzzState = Pick<PartyHostState, "buzz" | "phase" | "coolingDown"> & Partial<Pick<PartyHostState, "buzzLocks" | "buzzHolds" | "buzzedRight">>;

/** Everyone with a buzz, an answer, a wait or a song lock that Reset buzzers would clear; a lock held until unlocked stays. */
function heldBuzzers({ buzz, phase, coolingDown, buzzLocks = [], buzzHolds = [], buzzedRight = [] }: BuzzState): number[] {
  if (phase !== "guessing") return [];
  return [...buzzLine({ buzz }), ...buzz.lockedOut, ...buzzedRight, ...coolingDown, ...buzzLocks.filter((id) => !buzzHolds.includes(id))];
}

/** Whether a buzz on the current song is there to clear, so everyone could buzz again. */
export const buzzersUsed = (state: BuzzState): boolean => heldBuzzers(state).length > 0;

/** Whether this player has one to clear, so they alone could buzz again. */
export const buzzerHeld = (state: BuzzState, id: number): boolean => heldBuzzers(state).includes(id) || (state.buzzHolds ?? []).includes(id);

/** The players with those who buzzed on top, in the order they did; everyone else stays put. */
export function buzzedFirst<T extends { id: number }>(players: readonly T[], buzzed: readonly number[]): T[] {
  const line = buzzed.flatMap((id) => players.find((player) => player.id === id) ?? []);
  return [...line, ...players.filter((player) => !buzzed.includes(player.id))];
}
