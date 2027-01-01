import { describe, expect, it } from "vitest";
import { LOOT_WALL } from "../../shared/lootTerrain.ts";
import { bagOf, cardsAround, createLootWorld, dropCard, keepWalkers, LOOT_REACH, scatterCards, takeCard, TOWER_SONGS, walkTo, type LootWorld } from "./partyLootWorld.ts";

const middle = () => 0.5;

/** A box with players 1 and 2 in its middle and three cards: two at their feet, one far away. */
function boxOf(): LootWorld {
  const world = createLootWorld(3);
  walkTo(world, 1, null, 0, middle);
  walkTo(world, 2, null, 0, middle);
  const at = world.size / 2;
  world.cards = new Map([
    [0, { id: 0, title: "Bleach", holder: null, tower: null, x: at, y: at }],
    [1, { id: 1, title: "Naruto", holder: null, tower: null, x: at + 40, y: at }],
    [2, { id: 2, title: "Monster", holder: null, tower: null, x: at + 400, y: at }],
  ]);
  return world;
}

describe("scatterCards", () => {
  it("spreads every card inside the walls with room between them", () => {
    const world = createLootWorld(200);
    walkTo(world, 1, null, 0, () => 1);
    scatterCards(world, Array.from({ length: 60 }, (_, n) => `Show ${n}`));
    const cards = [...world.cards.values()];
    expect(cards).toHaveLength(60);
    for (const { x, y } of cards) for (const value of [x, y]) expect(value > LOOT_WALL && value < world.size - LOOT_WALL).toBe(true);
    const gaps = cards.flatMap((a) => cards.filter((b) => b.id > a.id).map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
    expect(Math.min(...gaps)).toBeGreaterThan(60);
    expect(world.walkers.get(1)!.x).toBeLessThan(world.size);
  });

  it("copes with one card, or none", () => {
    const world = createLootWorld(5);
    scatterCards(world, ["Only"]);
    expect(world.cards.size).toBe(1);
    scatterCards(world, []);
    expect(world.cards.size).toBe(0);
  });
});

describe("towers", () => {
  const built = (songs: number, towers: number) => {
    const world = createLootWorld(songs);
    scatterCards(world, Array.from({ length: songs }, (_, n) => `Show ${n}`), towers);
    const groups = Map.groupBy([...world.cards.values()].filter((card) => card.tower !== null), (card) => card.tower!);
    return { world, groups: [...groups.values()] };
  };

  it("gathers five songs in one place each, apart from everything else", () => {
    const { world, groups } = built(60, 4);
    expect(world.cards.size).toBe(60);
    expect(groups.map((cards) => cards.length)).toEqual([5, 5, 5, 5]);
    for (const cards of groups) expect(new Set(cards.map(({ x, y }) => `${x},${y}`)).size).toBe(1);
    const spots = [...groups.map(([card]) => card!), ...[...world.cards.values()].filter((card) => card.tower === null)];
    expect(spots).toHaveLength(44);
    const gaps = spots.flatMap((a) => spots.filter((b) => b.id > a.id).map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
    expect(Math.min(...gaps)).toBeGreaterThan(LOOT_REACH);
    expect(world.size).toBe(createLootWorld(60).size);
  });

  it("builds only the towers it can fill", () => {
    expect(built(12, 40).groups).toHaveLength(2);
    expect(built(TOWER_SONGS - 1, 3).groups).toHaveLength(0);
    expect(built(60, 0).groups).toHaveLength(0);
  });

  it("keeps its other songs when one is taken, and a dropped song lies on its own", () => {
    const { world, groups } = built(5, 1);
    const { x, y } = groups[0]![0]!;
    walkTo(world, 1, null, 0);
    Object.assign(world.walkers.get(1)!, { x, y });
    expect(cardsAround(world, { x, y }).every((card) => card.tower === 0 && card.title !== null)).toBe(true);
    expect(takeCard(world, 1, 3, 5, null)).toBe("taken");
    expect(cardsAround(world, { x, y }).map((card) => card.id)).toEqual([0, 1, 2, 4]);
    dropCard(world, 1, 3);
    expect(world.cards.get(3)!.tower).toBeNull();
  });
});

describe("taking cards", () => {
  it("gives a card to whoever asks first, and to nobody after", () => {
    const world = boxOf();
    expect(takeCard(world, 1, 0, 5, null)).toBe("taken");
    expect(takeCard(world, 2, 0, 5, null)).toBe("gone");
    expect(bagOf(world, 1).map((card) => card.title)).toEqual(["Bleach"]);
    expect(cardsAround(world, world.walkers.get(2)!).map((card) => card.id)).toEqual([1, 2]);
  });

  it("answers a repeated request the same way without taking twice", () => {
    const world = boxOf();
    takeCard(world, 1, 0, 1, null);
    expect(takeCard(world, 1, 0, 1, null)).toBe("taken");
    expect(bagOf(world, 1)).toHaveLength(1);
  });

  it("needs the player to be near, and the card and player to exist", () => {
    const world = boxOf();
    expect(400).toBeGreaterThan(LOOT_REACH);
    expect(takeCard(world, 1, 2, 5, null)).toBe("far");
    expect(takeCard(world, 1, 99, 5, null)).toBe("gone");
    expect(takeCard(world, 9, 0, 5, null)).toBe("gone");
  });

  it("swaps when the bag is full, leaving the old card beside the player for anyone", () => {
    const world = boxOf();
    takeCard(world, 1, 0, 1, null);
    expect(takeCard(world, 1, 1, 1, null)).toBe("full");
    expect(takeCard(world, 1, 1, 1, 2)).toBe("full");
    expect(takeCard(world, 1, 1, 1, 0)).toBe("taken");
    expect(bagOf(world, 1).map((card) => card.id)).toEqual([1]);
    expect(takeCard(world, 2, 0, 1, null)).toBe("taken");
  });

  it("keeps the old card when the new one is already gone", () => {
    const world = boxOf();
    takeCard(world, 1, 0, 1, null);
    takeCard(world, 2, 1, 1, null);
    expect(takeCard(world, 1, 1, 1, 0)).toBe("gone");
    expect(bagOf(world, 1).map((card) => card.id)).toEqual([0]);
  });
});

describe("dropping cards", () => {
  it("drops only the player's own", () => {
    const world = boxOf();
    takeCard(world, 1, 0, 5, null);
    expect(dropCard(world, 2, 0)).toBe(false);
    expect(dropCard(world, 1, 0)).toBe(true);
    expect(dropCard(world, 1, 0)).toBe(false);
  });

  it("puts a removed player's cards back in the box", () => {
    const world = boxOf();
    takeCard(world, 1, 0, 5, null);
    keepWalkers(world, new Set([2]));
    expect(world.cards.get(0)!.holder).toBeNull();
    expect(takeCard(world, 2, 0, 5, null)).toBe("taken");
  });
});

describe("cardsAround", () => {
  it("previews visible cards but only collects within reach", () => {
    const world = boxOf();
    const at = world.walkers.get(1)!;
    expect(cardsAround(world, at).map((card) => card.title)).toEqual(["Bleach", "Naruto", "Monster"]);
    expect(cardsAround(world, at).map((card) => card.showTitle)).toEqual([true, true, false]);
    world.cards.get(2)!.x = at.x + LOOT_REACH + 1;
    expect(takeCard(world, 1, 2, 5, null)).toBe("far");
    world.cards.get(2)!.x = at.x + LOOT_REACH;
    expect(takeCard(world, 1, 2, 5, null)).toBe("taken");
    expect(cardsAround(world, { x: -2000, y: -2000 })).toEqual([]);
  });
});
