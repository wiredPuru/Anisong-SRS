// The looting box's ground. Phones and the server must agree on every step, so both run this file.

export interface LandPoint {
  x: number;
  y: number;
}

export interface LootRiver {
  width: number;
  /** `[x, y]` each. */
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

export const LOOT_THEMES = ["night", "meadow", "desert", "snow", "volcano"] as const;
export type LootTheme = (typeof LOOT_THEMES)[number];
/** How the water lies. */
export const LOOT_LAYOUTS = ["winding", "parallel", "cross", "corners", "fork", "lake", "island", "ponds"] as const;
export type LootLayout = (typeof LOOT_LAYOUTS)[number];

export interface LootTerrain {
  /** Tells a phone whether it already has this map. */
  id: number;
  size: number;
  theme: LootTheme;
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
/** Tries at a layout before another one is drawn instead. */
const ATTEMPTS = 25;

export const openLand = (size: number): LootTerrain => ({ id: 0, size, theme: "night", rivers: [], bridges: [], obstacles: [] });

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

type Dice = () => number;
const between = (random: Dice, low: number, high: number) => low + random() * (high - low);
const pick = <T>(random: Dice, from: readonly T[]): T => from[Math.floor(random() * from.length)]!;

/** A river from one spot to another, bending up to about `bend` of the way across the box. */
function drawRiver(size: number, from: LandPoint, to: LandPoint, bend: number, random: Dice): LootRiver {
  const long = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(2, Math.round(long / RIVER_STEP));
  const side = { x: -(to.y - from.y) / long, y: (to.x - from.x) / long };
  const waves = [
    { reach: size * bend, length: size * between(random, 0.7, 1.2), start: random() * Math.PI * 2 },
    { reach: between(random, 40, 90), length: between(random, 900, 1400), start: random() * Math.PI * 2 },
  ];
  const points = Array.from({ length: steps + 1 }, (_, n): [number, number] => {
    const share = n / steps;
    // Both ends stay where they were put, so a branch starts in the water it leaves.
    const loose = Math.min(1, share * 5, (1 - share) * 5);
    const aside = loose * waves.reduce((sum, { reach, length, start }) => sum + reach * Math.sin(((share * long) / length) * Math.PI * 2 + start), 0);
    return [Math.round(from.x + (to.x - from.x) * share + side.x * aside), Math.round(from.y + (to.y - from.y) * share + side.y * aside)];
  });
  return { width: Math.round(between(random, 110, 175)), points };
}

/** A river running round a piece of land. */
function drawMoat(size: number, random: Dice): LootRiver {
  const middle = { x: size * between(random, 0.4, 0.6), y: size * between(random, 0.4, 0.6) };
  const radius = size * between(random, 0.2, 0.27);
  const waves = [2, 3, 5].map((bumps) => ({ bumps, reach: between(random, 0.03, 0.22 / bumps), start: random() * Math.PI * 2 }));
  const steps = Math.round((radius * Math.PI * 2) / RIVER_STEP);
  const points = Array.from({ length: steps + 1 }, (_, n): [number, number] => {
    const angle = ((n % steps) / steps) * Math.PI * 2;
    const reach = radius * waves.reduce((sum, wave) => sum + wave.reach * Math.sin(angle * wave.bumps + wave.start), 1);
    return [Math.round(middle.x + Math.cos(angle) * reach), Math.round(middle.y + Math.sin(angle) * reach)];
  });
  return { width: Math.round(between(random, 110, 160)), points };
}

/** A spot just outside a wall, `along` it from 0 to 1. Walls count clockwise from the top. */
function outside(size: number, wall: number, along: number): LandPoint {
  const far = size + RIVER_STEP;
  return [{ x: along * size, y: -RIVER_STEP }, { x: far, y: along * size }, { x: along * size, y: far }, { x: -RIVER_STEP, y: along * size }][wall % 4]!;
}

/** Where a line from inside the box leaves it. */
function wayOut(size: number, from: LandPoint, angle: number): LandPoint {
  const way = { x: Math.cos(angle), y: Math.sin(angle) };
  const until = (at: number, step: number) => (step > 0 ? (size - at) / step : step < 0 ? -at / step : Infinity);
  const long = Math.min(until(from.x, way.x), until(from.y, way.y)) + RIVER_STEP;
  return { x: from.x + way.x * long, y: from.y + way.y * long };
}

interface Water {
  rivers: LootRiver[];
  lakes: LootObstacle[];
}

/** Lays the water out; a bigger box has more of it. */
function layWater(layout: LootLayout, size: number, random: Dice): Water {
  const more = size < 3200 ? 0 : size < 7000 ? 1 : 2;
  const wall = Math.floor(random() * 4);
  const river = (from: LandPoint, to: LandPoint, bend = between(random, 0.02, 0.06)) => drawRiver(size, from, to, bend, random);
  const across = (from: number, low: number, high: number, bend?: number) => river(outside(size, from, between(random, low, high)), outside(size, from + 2, between(random, low, high)), bend);
  const lake = (r: number, low: number, high: number): LootObstacle => ({ kind: "pond", r: Math.round(r), x: Math.round(size * between(random, low, high)), y: Math.round(size * between(random, low, high)) });
  switch (layout) {
    case "winding":
      return { rivers: [across(wall, 0.35, 0.65, between(random, 0.12, 0.19))], lakes: [] };
    case "parallel": {
      const count = 2 + (more > 1 ? 1 : 0);
      return { rivers: Array.from({ length: count }, (_, n) => across(wall, (n + 0.7) / (count + 0.4), (n + 0.9) / (count + 0.4), between(random, 0.01, 0.05))), lakes: [] };
    }
    case "cross":
      return { rivers: [across(wall, 0.25, 0.75), across(wall + 1, 0.25, 0.75), ...(more > 1 ? [across(wall, 0.05, 0.25)] : [])], lakes: [] };
    case "corners":
      return {
        rivers: Array.from({ length: 1 + Math.min(2, more) + (random() < 0.5 ? 1 : 0) }, (_, n) => {
          // The corner after each wall: walls 0 and 1 meet it at their far and near end, and so on round.
          const corner = wall + [0, 2, 1, 3][n]!;
          const cut = () => between(random, 0.3, 0.46);
          const [first, second] = [[1 - cut(), cut()], [1 - cut(), 1 - cut()], [cut(), 1 - cut()], [cut(), cut()]][corner % 4]!;
          return river(outside(size, corner, first!), outside(size, corner + 1, second!), 0.02);
        }),
        lakes: [],
      };
    case "fork": {
      const main = across(wall, 0.35, 0.65);
      const arms = Array.from({ length: 1 + (more > 0 && random() < 0.6 ? 1 : 0) }, (_, n) => {
        const [x, y] = main.points[Math.floor(main.points.length * between(random, 0.3, 0.7))]!;
        return river({ x, y }, outside(size, wall + 1 + n * 2, between(random, 0.15, 0.85)));
      });
      return { rivers: [main, ...arms], lakes: [] };
    }
    case "lake": {
      const middle = lake(size * between(random, 0.08, 0.13), 0.38, 0.62);
      const count = 2 + Math.floor(random() * (1 + more));
      const start = random() * Math.PI * 2;
      const rivers = Array.from({ length: count }, (_, n) => river(middle, wayOut(size, middle, start + ((n + between(random, -0.2, 0.2)) / count) * Math.PI * 2)));
      return { rivers, lakes: [middle] };
    }
    case "island": {
      const moat = drawMoat(size, random);
      const [x, y] = moat.points[Math.floor(random() * moat.points.length)]!;
      const flows = more > 0 && random() < 0.6;
      return { rivers: [moat, ...(flows ? [river({ x, y }, wayOut(size, { x, y }, Math.atan2(y - size / 2, x - size / 2)))] : [])], lakes: [] };
    }
    case "ponds":
      return { rivers: [across(wall, 0.1, 0.3)], lakes: Array.from({ length: 3 + more * 2 }, () => lake(size * between(random, 0.04, 0.075), 0.12, 0.88)) };
  }
}

function buildBridges(size: number, { rivers, lakes }: Water, random: Dice): LootBridge[] {
  const bridges: LootBridge[] = [];
  for (const river of rivers) {
    const wanted = Math.max(2, Math.round((river.points.length * RIVER_STEP) / UNITS_PER_BRIDGE));
    for (let slot = 0; slot < wanted; slot += 1) {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const n = 1 + Math.floor(((slot + 0.15 + random() * 0.7) / wanted) * (river.points.length - 2));
        const [x, y] = river.points[n]!;
        const [[ax, ay], [bx, by]] = [river.points[n - 1]!, river.points[n + 1]!];
        const walls = Math.min(x, y, size - x, size - y);
        if (walls < 200 || rivers.some((other) => other !== river && toRiver(other, { x, y }) < 300)) continue;
        if (lakes.some((lake) => Math.hypot(lake.x - x, lake.y - y) < lake.r + 220)) continue;
        if (bridges.some((bridge) => Math.hypot(bridge.x - x, bridge.y - y) < 350)) continue;
        bridges.push({ x, y, angle: Math.round((Math.atan2(by - ay, bx - ax) * 180) / Math.PI + 90), length: river.width + 110, width: BRIDGE_WIDTH });
        break;
      }
    }
  }
  return bridges;
}

/** Adds ponds and rocks where there is room, more on some maps than on others. */
function placeObstacles(size: number, { rivers, lakes }: Water, bridges: LootBridge[], random: Dice): LootObstacle[] {
  const placed: LootObstacle[] = [];
  const add = (one: LootObstacle, room: number) => {
    const { x, y, r } = one;
    if (Math.min(x, y, size - x, size - y) < r + room) return;
    if (rivers.some((river) => toRiver(river, one) < river.width / 2 + r + room)) return;
    if (bridges.some((bridge) => Math.hypot(bridge.x - x, bridge.y - y) < bridge.length / 2 + r + room)) return;
    if (placed.some((other) => Math.hypot(other.x - x, other.y - y) < other.r + r + room)) return;
    placed.push(one);
  };
  // The lake its rivers run into is where it should be; loose ones need room like anything else.
  for (const lake of lakes) {
    if (rivers.some(({ points: [start] }) => start![0] === lake.x && start![1] === lake.y)) placed.push(lake);
    else add(lake, 100);
  }
  const ponds = random() * 0.7;
  const wanted = placed.length + Math.round((size / 1000) ** 2 * between(random, 0.35, 1.2));
  for (let attempt = 0; attempt < wanted * 8 && placed.length < wanted; attempt += 1) {
    const kind = random() < ponds ? "pond" : "rocks";
    const r = Math.round(kind === "pond" ? between(random, 70, 150) : between(random, 32, 85));
    add({ kind, r, x: Math.round(random() * size), y: Math.round(random() * size) }, 100);
  }
  return placed;
}

/** What kind of map a seed draws. */
export function terrainLook(seed: number): { theme: LootTheme; layout: LootLayout } {
  const random = dice(seed);
  return { theme: pick(random, LOOT_THEMES), layout: pick(random, LOOT_LAYOUTS) };
}

/** Draws a map where every side can be walked to: rivers with a few bridges, lakes, ponds and rocks. */
export function makeTerrain(size: number, seed: number): LootTerrain {
  const { theme, layout } = terrainLook(seed);
  const id = (seed ^ size) >>> 0;
  const first = LOOT_LAYOUTS.indexOf(layout);
  for (let attempt = 0; attempt < ATTEMPTS * LOOT_LAYOUTS.length; attempt += 1) {
    const random = dice(seed + (attempt + 1) * 7919);
    const water = layWater(LOOT_LAYOUTS[(first + Math.floor(attempt / ATTEMPTS)) % LOOT_LAYOUTS.length]!, size, random);
    const bridges = buildBridges(size, water, random);
    const terrain: LootTerrain = { id, size, theme, rivers: water.rivers, bridges, obstacles: placeObstacles(size, water, bridges, random) };
    // Slivers between a bank and a wall may be out of reach; a whole side may not.
    if (bridges.length && surveyLand(terrain).share > 0.98) return terrain;
  }
  return { ...openLand(size), id, theme };
}
