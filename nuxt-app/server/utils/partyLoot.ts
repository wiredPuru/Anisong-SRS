import type { PartyLootPhase } from "./partyGame.ts";
import { createLootWorld, keepWalkers, listWalkers, LOOT_SPEED, walkTo, type LootPoint, type LootWalkerView, type LootWorld } from "./partyLootWorld.ts";
import { getPartyState, setPartyLoot } from "./partyStore.ts";

const DEFAULT_TITLES = 60;

/** What a phone in the box gets back for each step it takes. */
export interface LootPhoneView {
  phase: PartyLootPhase;
  size: number;
  /** World units a second, so the phone walks as fast as the server allows. */
  speed: number;
  me: LootPoint;
  players: (LootWalkerView & { name: string })[];
}

let world: LootWorld | null = null;

export function openLoot(): void {
  world = createLootWorld(DEFAULT_TITLES);
  setPartyLoot({ phase: "ready" });
}

export function closeLoot(): void {
  world = null;
  if (getPartyState().loot) setPartyLoot(null);
}

/** The open box with only players still in the game in it; null while there is none. */
function openBox(): { world: LootWorld; phase: PartyLootPhase } | null {
  const { loot, scoreboard } = getPartyState();
  if (!world || !loot) return null;
  keepWalkers(world, new Set(scoreboard.players.map(({ id }) => id)));
  return { world, phase: loot.phase };
}

function phoneView({ world, phase }: { world: LootWorld; phase: PartyLootPhase }, playerId: number, me: LootPoint, now: number): LootPhoneView {
  const names = new Map(getPartyState().scoreboard.players.map(({ id, name }) => [id, name]));
  const players = listWalkers(world, now)
    .filter(({ id }) => id !== playerId)
    .map((walker) => ({ ...walker, name: names.get(walker.id) ?? "" }));
  return { phase, size: world.size, speed: LOOT_SPEED, me, players };
}

/** Moves a player and tells them who is where; null while there is no box. */
export function walkLoot(playerId: number, target: LootPoint | null, now = Date.now()): LootPhoneView | null {
  const box = openBox();
  if (!box) return null;
  return phoneView(box, playerId, walkTo(box.world, playerId, box.phase === "over" ? null : target, now), now);
}

/** What a player's phone shows, for the host to look at; the middle of the box for someone not in it. */
export function lookLoot(playerId: number, now = Date.now()): LootPhoneView | null {
  const box = openBox();
  if (!box) return null;
  const { x, y } = box.world.walkers.get(playerId) ?? { x: box.world.size / 2, y: box.world.size / 2 };
  return phoneView(box, playerId, { x, y }, now);
}
