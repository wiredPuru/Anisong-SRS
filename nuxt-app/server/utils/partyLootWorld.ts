import { canReach, LOOT_WALL, makeTerrain, mapLand, nearestLand, openLand, trustStep, type LootGround } from "../../shared/lootTerrain.ts";

/** World units a second; the phone walks at the same speed (app/utils/partyLootWalk.ts). */
export const LOOT_SPEED = 260;
/** Saved-up walking time, so a phone on a slow connection is not held back. */
const MAX_SAVED_SECONDS = 1.5;
/** Room for uneven request timing. */
const SPEED_SLACK = 1.15;
/** About two and a half seconds of walking between neighbouring cards. */
const UNITS_PER_TITLE = 650;
const SIZE_MIN = 1800;
/** A phone quiet for this long is shown as away. */
const AWAY_MS = 5000;
/** How close a player must be to pick a card up; the phone offers it at the same distance. */
export const LOOT_REACH = 120;
/** The phone is a step ahead of the server, so a grab from just outside still counts. */
const REACH_SLACK = 60;
/** How close a card's title can be read. */
const READ_DISTANCE = 200;
/** A little past the edge of any screen. */
const SEE_DISTANCE = 900;
/** Songs a tower offers at once. */
export const TOWER_SONGS = 5;
const CARD_MARGIN = 90;
const DROP_DISTANCE = 70;
/** Dry ground around a card, so it can be walked up to and does not hang over a bank. */
const CARD_ROOM = 45;
const PLACE_TRIES = 30;

export interface LootPoint {
  x: number;
  y: number;
}

interface LootWalker extends LootPoint {
  movedAt: number;
  /** World units this player may still cover. */
  budget: number;
}

export interface LootCard extends LootPoint {
  id: number;
  title: string;
  /** Whose bag it is in; null while it lies in the box. */
  holder: number | null;
  /** The tower offering it; null for a card lying on its own. */
  tower: number | null;
}

export interface LootWorld {
  size: number;
  ground: LootGround;
  /** Draws the rivers; null for an open field. */
  seed: number | null;
  walkers: Map<number, LootWalker>;
  cards: Map<number, LootCard>;
}

export type LootTake = "taken" | "gone" | "far" | "full";

/** A card as a phone sees it: a mystery until the player is close enough to read it. */
export interface LootCardView extends LootPoint {
  id: number;
  title: string | null;
  tower: number | null;
}

export interface LootWalkerView extends LootPoint {
  id: number;
  away: boolean;
}

const boxSize = (titles: number) => Math.max(SIZE_MIN, Math.round(Math.sqrt(titles) * UNITS_PER_TITLE));

const drawGround = (size: number, seed: number | null) => mapLand(seed === null ? openLand(size) : makeTerrain(size, seed));

export function createLootWorld(titles: number, seed: number | null = null): LootWorld {
  const size = boxSize(titles);
  return { size, seed, ground: drawGround(size, seed), walkers: new Map(), cards: new Map() };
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
    const landed = { ...nearestLand(world.ground, { x: spot(), y: spot() }), movedAt: now, budget: 0 };
    world.walkers.set(playerId, landed);
    return { x: landed.x, y: landed.y };
  }
  const elapsed = Math.max(0, now - walker.movedAt) / 1000;
  walker.budget = Math.min(MAX_SAVED_SECONDS * LOOT_SPEED, walker.budget + elapsed * LOOT_SPEED * SPEED_SLACK);
  walker.movedAt = now;
  if (target) {
    const wanted = { x: insideWalls(world, target.x), y: insideWalls(world, target.y) };
    const wantedDistance = distance(wanted, walker);
    const share = wantedDistance <= walker.budget ? 1 : walker.budget / wantedDistance;
    const step = { x: walker.x + (wanted.x - walker.x) * share, y: walker.y + (wanted.y - walker.y) * share };
    Object.assign(walker, trustStep(world.ground.terrain, { x: walker.x, y: walker.y }, step));
    walker.budget -= wantedDistance * share;
  }
  return { x: walker.x, y: walker.y };
}

function shuffled(count: number, random: () => number): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  for (let last = count - 1; last > 0; last -= 1) {
    const other = Math.floor(random() * (last + 1));
    [order[last], order[other]] = [order[other]!, order[last]!];
  }
  return order;
}

/** Room for a card at a spot the caller picks at random; the closest land when every pick is wet. */
function dryPlace(ground: LootGround, pick: () => LootPoint): LootPoint {
  let place = pick();
  for (let attempt = 0; attempt < PLACE_TRIES; attempt += 1) {
    const { x, y } = place;
    if ([[0, 0], [CARD_ROOM, 0], [-CARD_ROOM, 0], [0, CARD_ROOM], [0, -CARD_ROOM]].every(([dx, dy]) => canReach(ground, { x: x + dx!, y: y + dy! }))) return place;
    place = pick();
  }
  return nearestLand(ground, place);
}

/**
 * Spreads the cards evenly but not in rows, and fits the box to how many there are.
 * Each tower gathers five of them in one place; there are only as many as the cards can fill.
 */
export function scatterCards(world: LootWorld, titles: string[], towers = 0, random: () => number = Math.random): void {
  const before = world.size;
  world.size = boxSize(titles.length);
  if (world.size !== before) world.ground = drawGround(world.size, world.seed);
  // A smaller box brings everyone in together, rather than piling them up along a wall.
  for (const walker of world.walkers.values()) {
    const moved = (value: number) => insideWalls(world, (value / before) * world.size);
    Object.assign(walker, nearestLand(world.ground, { x: moved(walker.x), y: moved(walker.y) }));
  }
  const built = Math.min(towers, Math.floor(titles.length / TOWER_SONGS));
  const inTowers = built * TOWER_SONGS;
  const spots = built + titles.length - inTowers;
  const side = Math.max(1, Math.ceil(Math.sqrt(spots)));
  const cell = (world.size - CARD_MARGIN * 2) / side;
  const jitter = () => (0.5 + (random() - 0.5) * 0.6) * cell;
  const places = shuffled(side * side, random)
    .slice(0, spots)
    .map((at) => dryPlace(world.ground, () => ({ x: CARD_MARGIN + (at % side) * cell + jitter(), y: CARD_MARGIN + Math.floor(at / side) * cell + jitter() })));
  // The first places are the towers.
  const order = shuffled(titles.length, random);
  world.cards = new Map(
    titles.map((title, id) => {
      const turn = order[id]!;
      const tower = turn < inTowers ? Math.floor(turn / TOWER_SONGS) : null;
      return [id, { id, title, holder: null, tower, ...places[tower ?? built + turn - inTowers]! }];
    }),
  );
}

export function bagOf(world: LootWorld, playerId: number): LootCard[] {
  return [...world.cards.values()].filter((card) => card.holder === playerId);
}

/** Cards still lying in the box. */
export function cardsLeft(world: LootWorld): LootCard[] {
  return [...world.cards.values()].filter((card) => card.holder === null);
}

const distance = (a: LootPoint, b: LootPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/** Puts a card in a player's bag. A full bag needs a card to give up, which happens only if the grab works. */
export function takeCard(world: LootWorld, playerId: number, cardId: number, carry: number, dropId: number | null, random: () => number = Math.random): LootTake {
  const card = world.cards.get(cardId);
  const walker = world.walkers.get(playerId);
  if (!card || !walker) return "gone";
  // Asked again because the first answer got lost.
  if (card.holder === playerId) return "taken";
  if (card.holder !== null) return "gone";
  if (distance(card, walker) > LOOT_REACH + REACH_SLACK) return "far";
  if (bagOf(world, playerId).length >= carry && (dropId === null || !dropCard(world, playerId, dropId, random))) return "full";
  card.holder = playerId;
  return "taken";
}

/** Lays one of a player's cards down beside them; false when it was not theirs. */
export function dropCard(world: LootWorld, playerId: number, cardId: number, random: () => number = Math.random): boolean {
  const card = world.cards.get(cardId);
  const walker = world.walkers.get(playerId);
  if (!card || !walker || card.holder !== playerId) return false;
  const first = random() * Math.PI * 2;
  // Beside them on dry land, or at their feet when there is none.
  const spots = [0, 1, 2, 3, 4, 5, 6, 7].map((turn) => {
    const angle = first + (turn * Math.PI) / 4;
    return { x: insideWalls(world, walker.x + Math.cos(angle) * DROP_DISTANCE), y: insideWalls(world, walker.y + Math.sin(angle) * DROP_DISTANCE) };
  });
  const { x, y } = spots.find((spot) => canReach(world.ground, spot)) ?? walker;
  card.holder = null;
  card.tower = null;
  Object.assign(card, { x, y });
  return true;
}

export function cardsAround(world: LootWorld, at: LootPoint): LootCardView[] {
  return cardsLeft(world)
    .filter((card) => distance(card, at) <= SEE_DISTANCE)
    .map((card) => ({ id: card.id, x: Math.round(card.x), y: Math.round(card.y), tower: card.tower, title: distance(card, at) <= READ_DISTANCE ? card.title : null }));
}

/** Takes players who left the game out of the box; what they carried is left where they stood. */
export function keepWalkers(world: LootWorld, playerIds: ReadonlySet<number>): void {
  for (const id of [...world.walkers.keys()]) {
    if (playerIds.has(id)) continue;
    for (const card of bagOf(world, id)) dropCard(world, id, card.id);
    world.walkers.delete(id);
  }
}

export function listWalkers(world: LootWorld, now: number): LootWalkerView[] {
  return [...world.walkers].map(([id, { x, y, movedAt }]) => ({ id, x: Math.round(x), y: Math.round(y), away: now - movedAt > AWAY_MS }));
}

/** The card a phone wants to take or drop, or null for none. */
export function parseCardId(value: unknown): number | null {
  return Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : null;
}

/** Where a phone says it is, or null when it does not say. */
export function parseLootPoint(body: unknown): LootPoint | null {
  const { x, y } = (body ?? {}) as { x?: unknown; y?: unknown };
  return typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}
