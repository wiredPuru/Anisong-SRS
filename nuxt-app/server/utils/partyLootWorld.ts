/** World units a second; the phone walks at the same speed (app/utils/partyLootWalk.ts). */
export const LOOT_SPEED = 260;
/** Saved-up walking time, so a phone on a slow connection is not held back. */
const MAX_SAVED_SECONDS = 1.5;
/** Room for uneven request timing. */
const SPEED_SLACK = 1.15;
/** Keeps a whole character inside the walls. */
export const LOOT_WALL = 30;
const UNITS_PER_TITLE = 260;
const SIZE_MIN = 1100;
/** A phone quiet for this long is shown as away. */
const AWAY_MS = 5000;

export interface LootPoint {
  x: number;
  y: number;
}

interface LootWalker extends LootPoint {
  movedAt: number;
  /** World units this player may still cover. */
  budget: number;
}

export interface LootWorld {
  size: number;
  walkers: Map<number, LootWalker>;
}

export interface LootWalkerView extends LootPoint {
  id: number;
  away: boolean;
}

export function createLootWorld(titles: number): LootWorld {
  return { size: Math.max(SIZE_MIN, Math.round(Math.sqrt(titles) * UNITS_PER_TITLE)), walkers: new Map() };
}

function insideWalls(world: LootWorld, value: number): number {
  return Math.min(world.size - LOOT_WALL, Math.max(LOOT_WALL, value));
}

/**
 * Puts a player where they say they walked to, or as far towards it as they
 * could have come since last time. A player new to the box lands at random.
 */
export function walkTo(world: LootWorld, playerId: number, target: LootPoint | null, now: number, random: () => number = Math.random): LootPoint {
  const walker = world.walkers.get(playerId);
  if (!walker) {
    const spot = () => insideWalls(world, random() * world.size);
    const landed = { x: spot(), y: spot(), movedAt: now, budget: 0 };
    world.walkers.set(playerId, landed);
    return { x: landed.x, y: landed.y };
  }
  const elapsed = Math.max(0, now - walker.movedAt) / 1000;
  walker.budget = Math.min(MAX_SAVED_SECONDS * LOOT_SPEED, walker.budget + elapsed * LOOT_SPEED * SPEED_SLACK);
  walker.movedAt = now;
  if (target) {
    const wanted = { x: insideWalls(world, target.x), y: insideWalls(world, target.y) };
    const distance = Math.hypot(wanted.x - walker.x, wanted.y - walker.y);
    const share = distance <= walker.budget ? 1 : walker.budget / distance;
    walker.x += (wanted.x - walker.x) * share;
    walker.y += (wanted.y - walker.y) * share;
    walker.budget -= distance * share;
  }
  return { x: walker.x, y: walker.y };
}

/** Takes players who left the game out of the box. */
export function keepWalkers(world: LootWorld, playerIds: ReadonlySet<number>): void {
  for (const id of [...world.walkers.keys()]) if (!playerIds.has(id)) world.walkers.delete(id);
}

export function listWalkers(world: LootWorld, now: number): LootWalkerView[] {
  return [...world.walkers].map(([id, { x, y, movedAt }]) => ({ id, x: Math.round(x), y: Math.round(y), away: now - movedAt > AWAY_MS }));
}

/** Where a phone says it is, or null when it does not say. */
export function parseLootPoint(body: unknown): LootPoint | null {
  const { x, y } = (body ?? {}) as { x?: unknown; y?: unknown };
  return typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}
