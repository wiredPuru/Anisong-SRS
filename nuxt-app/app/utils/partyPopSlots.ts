const ROWS = 10;
const COLUMNS = 2;
// Neighbouring pops land far apart, and both halves of a row fill only once every row is in use.
const ROW_ORDER = [2, 6, 4, 8, 1, 5, 9, 3, 7, 0];

/** One place per player the scoreboard can hold, so no two pops ever share one. */
export const POP_SLOTS = ROWS * COLUMNS;

/** The first free place at or after `from`, looking round once; `from` itself when all are taken. */
export function freePopSlot(taken: readonly number[], from: number): number {
  for (let step = 0; step < POP_SLOTS; step += 1) {
    const slot = (from + step) % POP_SLOTS;
    if (!taken.includes(slot)) return slot;
  }
  return from % POP_SLOTS;
}

/** Where a place sits, as a row and a half of the screen. */
export function popSlotCell(slot: number): { row: number; column: number } {
  const lap = Math.floor(slot / ROWS);
  return { row: ROW_ORDER[slot % ROWS]!, column: (slot + lap) % COLUMNS };
}
