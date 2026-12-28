import { describe, expect, it } from "vitest";
import { cardInReach, corrected, isWalkKey, keyDirection, LOOT_REACH, LOOT_WALL, lootZoom, playerHue, stickDirection, walk } from "./partyLootWalk";
import { LOOT_REACH as SERVER_REACH, LOOT_WALL as SERVER_WALL } from "../../server/utils/partyLootWorld";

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
  it("covers speed times time and stops at the same walls as the server", () => {
    expect(walk({ x: 100, y: 100 }, { x: 1, y: 0 }, 200, 0.5, 1000)).toEqual({ x: 200, y: 100 });
    expect(walk({ x: 990, y: 5 }, { x: 1, y: -1 }, 200, 1, 1000)).toEqual({ x: 1000 - LOOT_WALL, y: LOOT_WALL });
    expect(LOOT_WALL).toBe(SERVER_WALL);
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

describe("what a player sees", () => {
  it("shows every screen the same amount of the box", () => {
    const area = (w: number, h: number) => (w / lootZoom(w, h)) * (h / lootZoom(w, h));
    expect(area(390, 844)).toBeCloseTo(area(1600, 900));
    expect(lootZoom(0, 0)).toBe(1);
  });

  it("tells twenty players apart by colour", () => {
    expect(new Set(Array.from({ length: 20 }, (_, id) => playerHue(id + 1))).size).toBe(20);
  });
});
