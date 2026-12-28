import { describe, expect, it } from "vitest";
import { bagOf, cardsAround, createLootWorld, dropCard, keepWalkers, LOOT_REACH, LOOT_WALL, scatterCards, takeCard, walkTo, type LootWorld } from "./partyLootWorld.ts";

const middle = () => 0.5;

/** A box with players 1 and 2 in its middle and three cards: two at their feet, one far away. */
function boxOf(): LootWorld {
  const world = createLootWorld(3);
  walkTo(world, 1, null, 0, middle);
  walkTo(world, 2, null, 0, middle);
  const at = world.size / 2;
  world.cards = new Map([
    [0, { id: 0, title: "Bleach", holder: null, x: at, y: at }],
    [1, { id: 1, title: "Naruto", holder: null, x: at + 40, y: at }],
    [2, { id: 2, title: "Monster", holder: null, x: at + 400, y: at }],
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
  it("names a card only up close, and leaves out what is past the screen", () => {
    const world = boxOf();
    const at = world.walkers.get(1)!;
    expect(cardsAround(world, at).map((card) => card.title)).toEqual(["Bleach", "Naruto", null]);
    expect(cardsAround(world, { x: at.x - 700, y: at.y }).map((card) => card.id)).toEqual([0, 1]);
  });
});
