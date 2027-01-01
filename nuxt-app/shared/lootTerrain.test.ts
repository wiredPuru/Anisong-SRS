import { describe, expect, it } from "vitest";
import { canReach, canStand, clearWay, findRoute, LOOT_LAYOUTS, LOOT_THEMES, makeTerrain, mapLand, nearestLand, openLand, terrainLook, trustStep, walkOver, type LootTerrain } from "./lootTerrain";

/** A river straight down the middle, with one bridge across at y 500. */
const land: LootTerrain = {
  id: 1,
  size: 1000,
  theme: "night",
  rivers: [{ width: 120, points: [[500, -100], [500, 1100]] }],
  bridges: [{ x: 500, y: 500, angle: 0, length: 230, width: 130 }],
  obstacles: [{ kind: "rocks", x: 200, y: 200, r: 50 }],
};

describe("makeTerrain", () => {
  const sizes = [1300, 2520, 3563, 6505];
  const maps = sizes.flatMap((size) => Array.from({ length: 12 }, (_, seed) => makeTerrain(size, seed * 1000 + 1)));

  it("always has rivers, with bridges over them", () => {
    expect(maps.every(({ rivers, bridges }) => rivers.length > 0 && bridges.length > 0)).toBe(true);
  });

  it("draws every layout and colour, and rivers that do not all cross", () => {
    const looks = Array.from({ length: 200 }, (_, seed) => terrainLook(seed));
    expect(new Set(looks.map(({ layout }) => layout)).size).toBe(LOOT_LAYOUTS.length);
    expect(new Set(looks.map(({ theme }) => theme)).size).toBe(LOOT_THEMES.length);
    const seedOf = (wanted: string) => looks.findIndex(({ layout }) => layout === wanted);
    const [first, second] = makeTerrain(5035, seedOf("parallel")).rivers;
    const gaps = first!.points.flatMap(([ax, ay]) => second!.points.map(([bx, by]) => Math.hypot(ax - bx, ay - by)));
    expect(Math.min(...gaps)).toBeGreaterThan(300);
    expect(makeTerrain(5035, seedOf("lake")).obstacles[0]!.r).toBeGreaterThan(350);
    const moat = makeTerrain(5035, seedOf("island")).rivers[0]!.points;
    expect(moat.at(-1)).toEqual(moat[0]);
  });

  it("lets both banks of every bridge be walked to", () => {
    for (const map of maps) {
      const ground = mapLand(map);
      for (const { x, y, angle, length } of map.bridges) {
        const way = (angle * Math.PI) / 180;
        for (const side of [-1, 1]) expect(canReach(ground, nearestLand(ground, { x: x + (Math.cos(way) * side * length) / 2, y: y + (Math.sin(way) * side * length) / 2 }))).toBe(true);
        expect(canStand(map, { x, y })).toBe(true);
      }
    }
  });

  it("draws the same map from the same seed", () => {
    expect(makeTerrain(5035, 42)).toEqual(makeTerrain(5035, 42));
    expect(makeTerrain(5035, 42).id).not.toBe(makeTerrain(5035, 43).id);
  });
});

describe("walkOver", () => {
  it("stops at the water and crosses on the bridge", () => {
    const stopped = walkOver(land, { x: 300, y: 800 }, { x: 700, y: 800 });
    expect(stopped.x).toBeGreaterThan(400);
    expect(stopped.x).toBeLessThanOrEqual(420);
    expect(walkOver(land, { x: 300, y: 500 }, { x: 700, y: 500 })).toEqual({ x: 700, y: 500 });
  });

  it("slides along a bank, no faster than walking", () => {
    const from = { x: 419, y: 700 };
    const slid = walkOver(land, from, { x: 519, y: 800 });
    expect(slid.y).toBeGreaterThan(740);
    expect(Math.hypot(slid.x - from.x, slid.y - from.y)).toBeLessThan(142);
    expect(canStand(land, slid)).toBe(true);
  });

  it("guides a player at the corner of a bridge onto it", () => {
    for (const y of [440, 455, 545, 560]) {
      let at = { x: 350, y };
      for (let n = 0; n < 60; n += 1) at = walkOver(land, at, { x: at.x + 10, y: at.y });
      expect(at.x).toBeGreaterThan(600);
    }
    expect(Math.abs(walkOver(land, { x: 419, y: 700 }, { x: 520, y: 700 }).y - 700)).toBeLessThan(5);
  });

  it("gets around a rock without steering", () => {
    let at = { x: 100, y: 220 };
    for (let n = 0; n < 60; n += 1) at = walkOver(land, at, { x: at.x + 10, y: at.y });
    expect(at.x).toBeGreaterThan(300);
  });

  it("goes anywhere in an open box, and out of the water when stuck in it", () => {
    expect(walkOver(openLand(1000), { x: 100, y: 100 }, { x: 900, y: 800 })).toEqual({ x: 900, y: 800 });
    expect(walkOver(land, { x: 500, y: 800 }, { x: 510, y: 800 })).toEqual({ x: 510, y: 800 });
  });
});

describe("trustStep", () => {
  it("believes a step around a corner but not one across a river", () => {
    expect(trustStep(land, { x: 300, y: 700 }, { x: 330, y: 720 })).toEqual({ x: 330, y: 720 });
    expect(trustStep(land, { x: 137, y: 165 }, { x: 165, y: 137 })).toEqual({ x: 165, y: 137 });
    expect(trustStep(land, { x: 400, y: 800 }, { x: 600, y: 800 }).x).toBeLessThanOrEqual(420);
  });
});

describe("findRoute", () => {
  it("goes over the bridge to the other side", () => {
    const route = findRoute(mapLand(land), { x: 300, y: 850 }, { x: 700, y: 850 });
    expect(route.at(-1)).toEqual({ x: 700, y: 850 });
    let at = { x: 300, y: 850 };
    for (const stop of route) {
      expect(clearWay(land, at, stop, 16)).toBe(true);
      at = stop;
    }
    expect(route.some(({ x, y }) => Math.abs(x - 500) < 120 && Math.abs(y - 500) < 60)).toBe(true);
  });
});
