import { LOOT_WALL, walkOver, type LootTerrain } from "#shared/lootTerrain";

export interface LootPoint {
  x: number;
  y: number;
}

/** How close a card must be to pick it up. Keep in step with LOOT_REACH in server/utils/partyLootWorld.ts. */
export const LOOT_REACH = 120;
/** A thumb resting near the middle of the stick stands still. */
const DEAD_ZONE = 0.18;
/** World units a screen shows, whatever its shape, so a big window sees no more than a phone. */
const VISIBLE_AREA = 2_325_000;
/** Cards, names and players are drawn no smaller than this much of their full size, so a small screen can still read them. */
const SMALLEST = 0.68;
const STILL: LootPoint = { x: 0, y: 0 };

const DIRECTIONS: Record<string, LootPoint> = {
  ArrowUp: { x: 0, y: -1 },
  KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  KeyD: { x: 1, y: 0 },
};

export const isWalkKey = (code: string): boolean => code in DIRECTIONS;

/** Which way the held keys point; a diagonal is no faster than a straight line. */
export function keyDirection(held: Iterable<string>): LootPoint {
  let x = 0;
  let y = 0;
  for (const code of held) {
    x += DIRECTIONS[code]?.x ?? 0;
    y += DIRECTIONS[code]?.y ?? 0;
  }
  x = Math.sign(x);
  y = Math.sign(y);
  const length = Math.hypot(x, y);
  return length ? { x: x / length, y: y / length } : STILL;
}

/** How a thumb `dx`, `dy` pixels from the stick's middle steers: full speed at `radius` and beyond. */
export function stickDirection(dx: number, dy: number, radius: number): LootPoint {
  const distance = Math.hypot(dx, dy);
  const reach = Math.min(1, distance / radius);
  return reach < DEAD_ZONE ? STILL : { x: (dx / distance) * reach, y: (dy / distance) * reach };
}

export function walk(from: LootPoint, direction: LootPoint, speed: number, seconds: number, terrain: LootTerrain): LootPoint {
  const inside = (value: number) => Math.min(terrain.size - LOOT_WALL, Math.max(LOOT_WALL, value));
  return walkOver(terrain, from, { x: inside(from.x + direction.x * speed * seconds), y: inside(from.y + direction.y * speed * seconds) });
}

/** Moves the player by however far the server put them from where they said they were, keeping the steps taken since. */
export function corrected(now: LootPoint, sent: LootPoint, allowed: LootPoint): LootPoint {
  const off = { x: allowed.x - sent.x, y: allowed.y - sent.y };
  return Math.hypot(off.x, off.y) < 0.5 ? now : { x: now.x + off.x, y: now.y + off.y };
}

/** The card a player would pick up from where they stand: the closest one in reach. */
export function cardInReach<T extends LootPoint>(cards: readonly T[], at: LootPoint): T | null {
  let nearest: T | null = null;
  let best = LOOT_REACH;
  for (const card of cards) {
    const away = Math.hypot(card.x - at.x, card.y - at.y);
    if (away > best) continue;
    nearest = card;
    best = away;
  }
  return nearest;
}

export interface LootTower extends LootPoint {
  id: number;
  /** Songs still in it. */
  left: number;
}

/** Splits what lies in the box into cards on their own and towers; an emptied tower is gone. */
export function groupTowers<T extends LootPoint & { tower: number | null }>(cards: readonly T[]): { loose: T[]; towers: LootTower[] } {
  const towers = new Map<number, LootTower>();
  for (const { tower, x, y } of cards) {
    if (tower === null) continue;
    const known = towers.get(tower);
    if (known) known.left += 1;
    else towers.set(tower, { id: tower, x, y, left: 1 });
  }
  return { loose: cards.filter(({ tower }) => tower === null), towers: [...towers.values()] };
}

/** Preview only cards still on the ground, including the remaining shows at a tower. */
export function lootPreview(cards: readonly { id: number; tower: number | null; title: string }[], id: number | null): string {
  const card = cards.find((entry) => entry.id === id);
  if (!card) return "";
  if (card.tower === null) return card.title;
  return cards.filter((entry) => entry.tower === card.tower).map((entry) => entry.title).join(" · ");
}

export function lootZoom(width: number, height: number): number {
  return width > 0 && height > 0 ? Math.sqrt((width * height) / VISIBLE_AREA) : 1;
}

/** How much larger to draw what stands in the box, on a screen where the view would make it too small. */
export function lootGrow(zoom: number): number {
  return Math.max(1, SMALLEST / zoom);
}

/** What is left of a gap between where a player is and where they are drawn, closing evenly over `left` seconds. */
export function closeGap(gap: LootPoint, left: number, seconds: number): LootPoint {
  const share = left > seconds ? 1 - seconds / left : 0;
  return { x: gap.x * share, y: gap.y * share };
}

/** A colour of their own for each player; neighbouring ids land far apart. */
export function playerHue(id: number): number {
  return Math.round((id * 137.508) % 360);
}
