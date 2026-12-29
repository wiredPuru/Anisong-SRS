import { describe, expect, it } from "vitest";
import { canReach, LOOT_WALL, nearestLand } from "../../shared/lootTerrain.ts";
import { createLootWorld, dropCard, keepWalkers, listWalkers, LOOT_SPEED, scatterCards, walkTo } from "./partyLootWorld.ts";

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

describe("a box with rivers", () => {
  const worlds = Array.from({ length: 10 }, (_, n) => {
    const world = createLootWorld(200, n * 97);
    for (let id = 1; id <= 5; id += 1) walkTo(world, id, null, 0);
    scatterCards(world, Array.from({ length: 60 }, (_, title) => `Show ${title}`), 5);
    return world;
  });

  it("puts every player and card where they can be walked to, even after the box shrinks", () => {
    for (const { ground, walkers, cards, size } of worlds) {
      expect(ground.terrain).toMatchObject({ size });
      expect(ground.terrain.rivers.length).toBeGreaterThan(0);
      for (const spot of [...walkers.values(), ...cards.values()]) expect(canReach(ground, spot)).toBe(true);
    }
  });

  it("does not let a phone claim the other bank", () => {
    const world = createLootWorld(5, 3);
    const { rivers: [river], bridges: [bridge] } = world.ground.terrain;
    walkTo(world, 1, null, 0);
    const [x, y] = river!.points.find((point) => Math.hypot(point[0] - bridge!.x, point[1] - bridge!.y) > 300 && Math.min(...point) > 300 && Math.max(...point) < world.size - 300)!;
    const across = { x: Math.cos((bridge!.angle * Math.PI) / 180) * 150, y: Math.sin((bridge!.angle * Math.PI) / 180) * 150 };
    const start = nearestLand(world.ground, { x: x - across.x, y: y - across.y });
    Object.assign(world.walkers.get(1)!, start);
    const claimed = nearestLand(world.ground, { x: x + across.x, y: y + across.y });
    const end = walkTo(world, 1, claimed, 5000);
    expect(Math.hypot(end.x - claimed.x, end.y - claimed.y)).toBeGreaterThan(100);
  });

  it("lays a dropped card on dry land", () => {
    for (const world of worlds) {
      const card = [...world.cards.values()][0]!;
      Object.assign(world.walkers.get(1)!, { x: world.ground.terrain.bridges[0]!.x, y: world.ground.terrain.bridges[0]!.y });
      card.holder = 1;
      dropCard(world, 1, card.id);
      expect(canReach(world.ground, card)).toBe(true);
    }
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
