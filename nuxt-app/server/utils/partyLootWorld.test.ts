import { describe, expect, it } from "vitest";
import { createLootWorld, keepWalkers, listWalkers, LOOT_SPEED, LOOT_WALL, scatterCards, walkTo } from "./partyLootWorld.ts";

const middle = () => 0.5;

function worldWith(id = 1) {
  const world = createLootWorld(60);
  walkTo(world, id, null, 0, middle);
  return world;
}

describe("createLootWorld", () => {
  it("grows with the number of titles and never gets cramped", () => {
    expect(createLootWorld(1).size).toBe(createLootWorld(5).size);
    expect(createLootWorld(100).size).toBeGreaterThan(createLootWorld(60).size);
  });
});

describe("walkTo", () => {
  it("lands a new player inside the walls, wherever they claim to be", () => {
    const world = createLootWorld(60);
    expect(walkTo(world, 1, { x: 9999, y: 9999 }, 0, () => 0)).toEqual({ x: LOOT_WALL, y: LOOT_WALL });
    expect(walkTo(world, 2, null, 0, () => 0.999999)).toEqual({ x: world.size - LOOT_WALL, y: world.size - LOOT_WALL });
  });

  it("takes a step that could have been walked", () => {
    const world = worldWith();
    const start = world.size / 2;
    expect(walkTo(world, 1, { x: start + 20, y: start - 10 }, 125)).toEqual({ x: start + 20, y: start - 10 });
  });

  it("stops a jump at walking distance, in the same direction", () => {
    const world = worldWith();
    const start = world.size / 2;
    const { x, y } = walkTo(world, 1, { x: start + 900, y: start }, 1000);
    expect(x - start).toBeGreaterThanOrEqual(LOOT_SPEED);
    expect(x - start).toBeLessThan(LOOT_SPEED * 1.2);
    expect(y).toBe(start);
  });

  it("does not let many quick requests add up to more than the time that passed", () => {
    const world = worldWith();
    const start = world.size / 2;
    let x = start;
    for (let ms = 10; ms <= 1000; ms += 10) x = walkTo(world, 1, { x: x + 100, y: start }, ms).x;
    expect(x - start).toBeLessThan(LOOT_SPEED * 1.2);
  });

  it("gives a late request the distance walked meanwhile, but not an endless store of it", () => {
    const world = worldWith();
    const start = world.size / 2;
    expect(walkTo(world, 1, { x: start + LOOT_SPEED, y: start }, 1000).x).toBe(start + LOOT_SPEED);
    const { x } = walkTo(world, 1, { x: LOOT_WALL, y: start }, 60_000);
    expect(start + LOOT_SPEED - x).toBeLessThanOrEqual(LOOT_SPEED * 1.5);
  });

  it("keeps players off the walls", () => {
    const world = createLootWorld(5);
    walkTo(world, 1, null, 0, () => 0);
    expect(walkTo(world, 1, { x: -500, y: LOOT_WALL }, 1000)).toEqual({ x: LOOT_WALL, y: LOOT_WALL });
  });

  it("stays put with a clock that went backwards", () => {
    const world = worldWith();
    const start = world.size / 2;
    expect(walkTo(world, 1, { x: start + 50, y: start }, -1000)).toEqual({ x: start, y: start });
  });
});

describe("the players in the box", () => {
  it("keeps everyone in the same part of a box that turns out smaller", () => {
    const world = worldWith();
    walkTo(world, 2, null, 0, () => 0.9);
    scatterCards(world, ["A", "B"]);
    expect(world.size).toBeLessThan(createLootWorld(60).size);
    expect(listWalkers(world, 0).map(({ x }) => x)).toEqual([world.size * 0.5, world.size * 0.9]);
  });

  it("drops who left the game and marks who went quiet", () => {
    const world = worldWith(1);
    walkTo(world, 2, null, 4000, middle);
    expect(listWalkers(world, 6000).map(({ id, away }) => [id, away])).toEqual([[1, true], [2, false]]);
    keepWalkers(world, new Set([2]));
    expect(listWalkers(world, 6000).map(({ id }) => id)).toEqual([2]);
  });
});
