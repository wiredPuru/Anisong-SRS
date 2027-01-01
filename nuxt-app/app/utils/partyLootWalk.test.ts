import { describe, expect, it } from "vitest";
import { cardInReach, closeGap, corrected, groupTowers, isWalkKey, keyDirection, LOOT_REACH, lootGrow, lootPreview, lootZoom, playerHue, stickDirection, walk } from "./partyLootWalk";
import { LOOT_REACH as SERVER_REACH } from "../../server/utils/partyLootWorld";
import { LOOT_WALL, openLand } from "#shared/lootTerrain";

const length = ({ x, y }: { x: number; y: number }) => Math.hypot(x, y);

describe("steering", () => {
  it("reads arrows and WASD, and cancels opposite keys", () => {
    expect(keyDirection(["ArrowRight"])).toEqual({ x: 1, y: 0 });
    expect(keyDirection(["KeyW", "ArrowUp"])).toEqual({ x: 0, y: -1 });
    expect(length(keyDirection(["KeyA", "KeyD"]))).toBe(0);
    expect(length(keyDirection([]))).toBe(0);
    expect([isWalkKey("KeyS"), isWalkKey("Space")]).toEqual([true, false]);
  });

  it("is no faster diagonally", () => {
    expect(length(keyDirection(["ArrowRight", "ArrowDown"]))).toBeCloseTo(1);
  });

  it("gives a stick a still middle and a top speed", () => {
    expect(length(stickDirection(0, 0, 50))).toBe(0);
    expect(length(stickDirection(5, 0, 50))).toBe(0);
    expect(stickDirection(25, 0, 50)).toEqual({ x: 0.5, y: 0 });
    expect(length(stickDirection(300, -400, 50))).toBeCloseTo(1);
  });
});

describe("walking", () => {
  it("covers speed times time and stops at the walls", () => {
    expect(walk({ x: 100, y: 100 }, { x: 1, y: 0 }, 200, 0.5, openLand(1000))).toEqual({ x: 200, y: 100 });
    expect(walk({ x: 990, y: 5 }, { x: 1, y: -1 }, 200, 1, openLand(1000))).toEqual({ x: 1000 - LOOT_WALL, y: LOOT_WALL });
  });

  it("keeps the steps taken while the server answered", () => {
    expect(corrected({ x: 130, y: 50 }, { x: 110, y: 50 }, { x: 110, y: 50 })).toEqual({ x: 130, y: 50 });
    expect(corrected({ x: 130, y: 50 }, { x: 110, y: 50 }, { x: 100, y: 50 })).toEqual({ x: 120, y: 50 });
  });
});

describe("cardInReach", () => {
  const me = { x: 100, y: 100 };
  it("offers the closest card, and none that is too far", () => {
    expect(cardInReach([{ x: 100, y: 190 }, { x: 140, y: 100 }], me)).toEqual({ x: 140, y: 100 });
    expect(cardInReach([{ x: 100 + LOOT_REACH + 1, y: 100 }], me)).toBeNull();
    expect(LOOT_REACH).toBe(SERVER_REACH);
  });
});

describe("groupTowers", () => {
  it("makes one tower of the songs sharing it and leaves the rest alone", () => {
    const at = (id: number, tower: number | null, x: number) => ({ id, tower, x, y: 5 });
    const { loose, towers } = groupTowers([at(1, 0, 10), at(2, null, 40), at(3, 0, 10), at(4, 2, 90)]);
    expect(loose.map(({ id }) => id)).toEqual([2]);
    expect(towers).toEqual([{ id: 0, x: 10, y: 5, left: 2 }, { id: 2, x: 90, y: 5, left: 1 }]);
    expect(groupTowers([])).toEqual({ loose: [], towers: [] });
  });
});

describe("what a player sees", () => {
  it("shows every screen the same amount of the box", () => {
    const area = (w: number, h: number) => (w / lootZoom(w, h)) * (h / lootZoom(w, h));
    expect(area(390, 844)).toBeCloseTo(2_325_000);
    expect(area(390, 844)).toBeCloseTo(area(1600, 900));
    expect(lootZoom(0, 0)).toBe(1);
  });

  it("keeps cards and names readable on a small screen only", () => {
    expect(lootGrow(1)).toBe(1);
    expect(lootZoom(390, 844) * lootGrow(lootZoom(390, 844))).toBeCloseTo(0.68);
  });

  it("closes a gap evenly and then stays on the player", () => {
    const half = closeGap({ x: 40, y: -20 }, 0.2, 0.1);
    expect(half.x).toBeCloseTo(20);
    expect(half.y).toBeCloseTo(-10);
    expect(length(closeGap(half, 0.1, 0.1))).toBe(0);
    expect(length(closeGap({ x: 5, y: 5 }, 0, 0.016))).toBe(0);
  });

  it("previews a loose card or a tower only while visible", () => {
    const cards = [{ id: 0, tower: null, title: "A" }, { id: 1, tower: 0, title: "B" }, { id: 2, tower: 0, title: "C" }];
    expect(lootPreview(cards, 0)).toBe("A");
    expect(lootPreview(cards, 1)).toBe("B · C");
    expect(lootPreview(cards.slice(1), 0)).toBe("");
  });

  it("tells twenty players apart by colour", () => {
    expect(new Set(Array.from({ length: 20 }, (_, id) => playerHue(id + 1))).size).toBe(20);
  });
});
