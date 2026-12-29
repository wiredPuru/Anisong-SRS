// The looting box's ground. Phones and the server must agree on every step, so both run this file.

export interface LandPoint {
  x: number;
  y: number;
}

export interface LootRiver {
  width: number;
  /** From wall to wall, `[x, y]` each. */
  points: [number, number][];
}

export interface LootBridge extends LandPoint {
  /** Which way it is walked, in degrees. */
  angle: number;
  length: number;
  width: number;
}

export interface LootObstacle extends LandPoint {
  kind: "pond" | "rocks";
  r: number;
}

export interface LootTerrain {
  /** Tells a phone whether it already has this map. */
  id: number;
  size: number;
  rivers: LootRiver[];
  bridges: LootBridge[];
  obstacles: LootObstacle[];
}

/** Which parts of a map can be walked to, in square cells. */
export interface LootGround {
  terrain: LootTerrain;
  side: number;
  /** 1 for every cell that can be reached from the main land. */
  reached: Uint8Array;
}

/** Keeps a whole character inside the walls. */
export const LOOT_WALL = 30;
/** How far a character's feet stay from water, rocks and a bridge's rails. */
const BODY = 20;
const CELL = 40;
const RIVER_STEP = 120;
const BRIDGE_WIDTH = 130;
/** One bridge for about every this much river, and never fewer than two. */
const UNITS_PER_BRIDGE = 1700;
/** Small steps, so nothing is jumped over. */
const STEP = 8;
/** How far a player turns to slide along a bank, nearest to their own direction first. */
const SLIDES = [15, -15, 30, -30, 45, -45, 60, -60, 75, -75].map((degrees) => (degrees * Math.PI) / 180);
/** How far past a bridge's rails and ends a player walking at it is still guided onto it. */
const GUIDE = 45;
/** A bend's corner may be cut by this much between two reports from a phone. */
const CORNER = 45;
const ATTEMPTS = 40;

export const openLand = (size: number): LootTerrain => ({ id: 0, size, rivers: [], bridges: [], obstacles: [] });

function toSegment(x: number, y: number, [ax, ay]: [number, number], [bx, by]: [number, number]): number {
  const dx = bx - ax;
  const dy = by - ay;
  const along = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - dx * along, y - ay - dy * along);
}

function toRiver(river: LootRiver, { x, y }: LandPoint): number {
  let nearest = Infinity;
  for (let n = 1; n < river.points.length; n += 1) nearest = Math.min(nearest, toSegment(x, y, river.points[n - 1]!, river.points[n]!));
  return nearest;
}

/** Where a spot is seen from a bridge: how far along it, and how far to its side. */
function fromBridge(bridge: LootBridge, { x, y }: LandPoint): { along: number; aside: number } {
  const angle = (bridge.angle * Math.PI) / 180;
  const dx = x - bridge.x;
  const dy = y - bridge.y;
  return { along: dx * Math.cos(angle) + dy * Math.sin(angle), aside: dy * Math.cos(angle) - dx * Math.sin(angle) };
}

function onBridge(bridge: LootBridge, at: LandPoint): boolean {
  const { along, aside } = fromBridge(bridge, at);
  return Math.abs(along) <= bridge.length / 2 && Math.abs(aside) <= bridge.width / 2 - BODY;
}

/** Whether a character can stand here. */
export function canStand({ size, rivers, bridges, obstacles }: LootTerrain, at: LandPoint): boolean {
  if (Math.min(at.x, at.y) < LOOT_WALL || Math.max(at.x, at.y) > size - LOOT_WALL) return false;
  if (obstacles.some(({ x, y, r }) => Math.hypot(at.x - x, at.y - y) < r + BODY)) return false;
  return bridges.some((bridge) => onBridge(bridge, at)) || rivers.every((river) => toRiver(river, at) >= river.width / 2 + BODY);
}

/** The direction onto a bridge for someone walking at the corner of it, who would otherwise stand still beside its rail. */
function towardsBridge(bridges: LootBridge[], at: LandPoint, heading: number): number | null {
  for (const bridge of bridges) {
    const angle = (bridge.angle * Math.PI) / 180;
    const { along, aside } = fromBridge(bridge, at);
    const across = Math.cos(heading - angle) * -Math.sign(along) > 0.7;
    if (across && Math.abs(along) <= bridge.length / 2 + GUIDE && Math.abs(aside) <= bridge.width / 2 + GUIDE) return angle - (Math.sign(aside) * Math.PI) / 2;
  }
  return null;
}

/** Walks from one spot towards another, sliding along whatever is in the way. */
export function walkOver(terrain: LootTerrain, from: LandPoint, to: LandPoint): LandPoint {
  let left = Math.hypot(to.x - from.x, to.y - from.y);
  // Someone standing in the water (their phone lost its place) may always walk out.
  if (!left || !canStand(terrain, from)) return to;
  const heading = Math.atan2(to.y - from.y, to.x - from.x);
  let at = from;
  while (left > 0) {
    const step = Math.min(STEP, left);
    left -= step;
    const { x, y } = at;
    const towards = (way: number, pace: number) => ({ x: x + Math.cos(way) * pace, y: y + Math.sin(way) * pace });
    let next: LandPoint | undefined = towards(heading, step);
    if (!canStand(terrain, next)) {
      const guide = towardsBridge(terrain.bridges, at, heading);
      const ways = SLIDES.map((turn) => towards(heading + turn, step * Math.cos(turn)));
      if (guide !== null) ways.unshift(towards(guide, step * 0.7));
      next = ways.find((spot) => canStand(terrain, spot));
    }
    if (!next) break;
    at = next;
  }
  // The exact spot asked for, when nothing was in the way.
  return Math.hypot(at.x - to.x, at.y - to.y) < 1e-6 ? to : at;
}

/** Whether a straight line stays on land, but for `spare` units. */
export function clearWay(terrain: LootTerrain, from: LandPoint, to: LandPoint, spare = 0): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / STEP));
  let blocked = 0;
  for (let n = 1; n <= steps; n += 1) {
    const at = { x: from.x + ((to.x - from.x) * n) / steps, y: from.y + ((to.y - from.y) * n) / steps };
    if (!canStand(terrain, at)) blocked += STEP;
    if (blocked > spare) return false;
  }
  return true;
}

/** Where a phone's step ends: where it says, unless that means crossing something it could not have. */
export function trustStep(terrain: LootTerrain, from: LandPoint, to: LandPoint): LandPoint {
  return canStand(terrain, to) && clearWay(terrain, from, to, CORNER) ? to : walkOver(terrain, from, to);
}

const cellMiddle = (cell: number, side: number): LandPoint => ({ x: ((cell % side) + 0.5) * CELL, y: (Math.floor(cell / side) + 0.5) * CELL });

function neighbours(cell: number, side: number): number[] {
  const column = cell % side;
  return [column > 0 ? cell - 1 : -1, column < side - 1 ? cell + 1 : -1, cell - side, cell + side].filter((next) => next >= 0 && next < side * side);
}

/** Cells that can be stood in. Only those near something need the exact check. */
function dryCells(terrain: LootTerrain, side: number): Uint8Array {
  const near = new Uint8Array(side * side);
  const mark = (left: number, top: number, right: number, bottom: number, reach: number) => {
    const clamp = (value: number) => Math.min(side - 1, Math.max(0, Math.floor(value / CELL)));
    for (let row = clamp(top - reach); row <= clamp(bottom + reach); row += 1) {
      near.fill(1, row * side + clamp(left - reach), row * side + clamp(right + reach) + 1);
    }
  };
  for (const { width, points } of terrain.rivers) {
    for (let n = 1; n < points.length; n += 1) {
      const [[ax, ay], [bx, by]] = [points[n - 1]!, points[n]!];
      mark(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by), width / 2 + BODY);
    }
  }
  for (const { x, y, r } of terrain.obstacles) mark(x, y, x, y, r + BODY);
  mark(0, 0, terrain.size, 0, LOOT_WALL);
  mark(0, terrain.size, terrain.size, terrain.size, LOOT_WALL);
  mark(0, 0, 0, terrain.size, LOOT_WALL);
  mark(terrain.size, 0, terrain.size, terrain.size, LOOT_WALL);
  return near.map((close, cell) => (!close || canStand(terrain, cellMiddle(cell, side)) ? 1 : 0));
}

/** Finds the largest stretch of land that can be walked without a break, and what share of all land it is. */
function surveyLand(terrain: LootTerrain): { ground: LootGround; share: number } {
  const side = Math.ceil(terrain.size / CELL);
  const dry = dryCells(terrain, side);
  const part = new Int32Array(side * side).fill(-1);
  let best = { part: -1, cells: 0 };
  let total = 0;
  for (let start = 0; start < dry.length; start += 1) {
    if (!dry[start] || part[start] !== -1) continue;
    const queue = [start];
    part[start] = start;
    for (let n = 0; n < queue.length; n += 1) {
      for (const next of neighbours(queue[n]!, side)) {
        if (!dry[next] || part[next] !== -1) continue;
        part[next] = start;
        queue.push(next);
      }
    }
    total += queue.length;
    if (queue.length > best.cells) best = { part: start, cells: queue.length };
  }
  return { ground: { terrain, side, reached: dry.map((_, cell) => (part[cell] === best.part ? 1 : 0)) }, share: best.cells / Math.max(1, total) };
}

export const mapLand = (terrain: LootTerrain): LootGround => surveyLand(terrain).ground;

const cellAt = ({ side }: LootGround, { x, y }: LandPoint): number => {
  const clamp = (value: number) => Math.min(side - 1, Math.max(0, Math.floor(value / CELL)));
  return clamp(y) * side + clamp(x);
};

/** Whether a player can walk here from the rest of the box. Along a bank a cell's middle can be wet while this spot is dry, so the cells around it count too. */
export function canReach(ground: LootGround, at: LandPoint): boolean {
  if (!canStand(ground.terrain, at)) return false;
  return [-CELL, 0, CELL].some((dy) => [-CELL, 0, CELL].some((dx) => ground.reached[cellAt(ground, { x: at.x + dx, y: at.y + dy })] === 1));
}

/** The spot itself when it can be reached, or the closest one that can. */
export function nearestLand(ground: LootGround, at: LandPoint): LandPoint {
  if (canReach(ground, at)) return at;
  let nearest = at;
  let best = Infinity;
  ground.reached.forEach((reached, cell) => {
    if (!reached) return;
    const middle = cellMiddle(cell, ground.side);
    const away = Math.hypot(middle.x - at.x, middle.y - at.y);
    if (away >= best) return;
    best = away;
    nearest = middle;
  });
  return nearest;
}

/** The corners of a way around everything between two spots, ending at `to`; empty when there is none. */
export function findRoute(ground: LootGround, from: LandPoint, to: LandPoint): LandPoint[] {
  const start = cellAt(ground, nearestLand(ground, from));
  const end = cellAt(ground, nearestLand(ground, to));
  const cameFrom = new Int32Array(ground.reached.length).fill(-1);
  cameFrom[start] = start;
  const queue = [start];
  for (let n = 0; n < queue.length && cameFrom[end] === -1; n += 1) {
    for (const next of neighbours(queue[n]!, ground.side)) {
      if (!ground.reached[next] || cameFrom[next] !== -1) continue;
      cameFrom[next] = queue[n]!;
      queue.push(next);
    }
  }
  if (cameFrom[end] === -1) return [];
  const cells: LandPoint[] = [];
  for (let cell = end; cell !== start; cell = cameFrom[cell]!) cells.unshift(cellMiddle(cell, ground.side));
  if (canReach(ground, to)) cells.push({ x: to.x, y: to.y });
  const route: LandPoint[] = [];
  let at = from;
  cells.forEach((cell, n) => {
    const next = cells[n + 1];
    if (next && clearWay(ground.terrain, at, next)) return;
    route.push(cell);
    at = cell;
  });
  return route;
}

/** Mulberry32: the same seed always draws the same map. */
function dice(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

function drawRiver(size: number, place: number, upright: boolean, random: () => number): LootRiver {
  const middle = size * (place + (random() - 0.5) * 0.08);
  const bends = [
    { reach: size * (0.03 + random() * 0.03), length: size * (0.7 + random() * 0.5), from: random() * Math.PI * 2 },
    { reach: 50 + random() * 40, length: 900 + random() * 500, from: random() * Math.PI * 2 },
  ];
  const points: [number, number][] = [];
  for (let along = -RIVER_STEP; along <= size + RIVER_STEP * 2; along += RIVER_STEP) {
    const across = Math.round(bends.reduce((sum, { reach, length, from }) => sum + reach * Math.sin((along / length) * Math.PI * 2 + from), middle));
    points.push(upright ? [across, along] : [along, across]);
  }
  return { width: Math.round(120 + random() * 50), points };
}

function buildBridges(size: number, rivers: LootRiver[], random: () => number): LootBridge[] {
  const bridges: LootBridge[] = [];
  for (const river of rivers) {
    const wanted = Math.max(2, Math.round(size / UNITS_PER_BRIDGE));
    for (let slot = 0; slot < wanted; slot += 1) {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const n = 1 + Math.floor(((slot + 0.15 + random() * 0.7) / wanted) * (river.points.length - 2));
        const [x, y] = river.points[n]!;
        const [[ax, ay], [bx, by]] = [river.points[n - 1]!, river.points[n + 1]!];
        const walls = Math.min(x, y, size - x, size - y);
        if (walls < 200 || rivers.some((other) => other !== river && toRiver(other, { x, y }) < 300)) continue;
        bridges.push({ x, y, angle: Math.round((Math.atan2(by - ay, bx - ax) * 180) / Math.PI + 90), length: river.width + 110, width: BRIDGE_WIDTH });
        break;
      }
    }
  }
  return bridges;
}

function placeObstacles(size: number, rivers: LootRiver[], bridges: LootBridge[], random: () => number): LootObstacle[] {
  const placed: LootObstacle[] = [];
  const wanted = Math.round((size / 1000) ** 2 * 0.7);
  for (let attempt = 0; attempt < wanted * 8 && placed.length < wanted; attempt += 1) {
    const kind = random() < 0.4 ? "pond" : "rocks";
    const r = Math.round(kind === "pond" ? 80 + random() * 60 : 35 + random() * 35);
    const at = { x: Math.round(random() * size), y: Math.round(random() * size) };
    const room = r + 100;
    if (Math.min(at.x, at.y, size - at.x, size - at.y) < room) continue;
    if (rivers.some((river) => toRiver(river, at) < river.width / 2 + room)) continue;
    if (bridges.some((bridge) => Math.hypot(bridge.x - at.x, bridge.y - at.y) < bridge.length / 2 + room)) continue;
    if (placed.some((other) => Math.hypot(other.x - at.x, other.y - at.y) < other.r + room)) continue;
    placed.push({ kind, r, ...at });
  }
  return placed;
}

/** Draws rivers with a few bridges, ponds and rocks, where every side can be walked to. */
export function makeTerrain(size: number, seed: number): LootTerrain {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const random = dice(seed + attempt * 7919);
    const upright = random() < 0.5;
    // One river in a small box, two that cross in a usual one, three in a big one.
    const rivers = (size < 3200 ? [0.5] : size < 7000 ? [0.5, null] : [0.32, 0.68, null]).map((place) => drawRiver(size, place ?? 0.5, place === null ? !upright : upright, random));
    const bridges = buildBridges(size, rivers, random);
    const terrain: LootTerrain = { id: (seed ^ size) >>> 0, size, rivers, bridges, obstacles: placeObstacles(size, rivers, bridges, random) };
    // Slivers between a bank and a wall may be out of reach; a whole side may not.
    if (surveyLand(terrain).share > 0.98) return terrain;
  }
  return { ...openLand(size), id: (seed ^ size) >>> 0 };
}
