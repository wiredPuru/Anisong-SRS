import { expect, it } from "vitest";
import { buzzedFirst, buzzerHeld, buzzersUsed, buzzLine } from "./partyBuzzOrder";

const players = [1, 2, 3, 4].map((id) => ({ id }));
const order = (buzzed: number[]) => buzzedFirst(players, buzzed).map(({ id }) => id);

it("puts whoever buzzed on top in the order they did, and skips anyone gone", () => {
  expect(order([])).toEqual([1, 2, 3, 4]);
  expect(order([3])).toEqual([3, 1, 2, 4]);
  expect(order([4, 9, 2])).toEqual([4, 2, 1, 3]);
});

it("lists the answering player before those waiting", () => {
  expect(buzzLine({ buzz: { playerId: 3, waiting: [1, 2], lockedOut: [4], winnerId: null } })).toEqual([3, 1, 2]);
  expect(buzzLine({ buzz: { playerId: null, waiting: [], lockedOut: [4], winnerId: 1 } })).toEqual([]);
});

it("knows when there are buzzes to reset", () => {
  const none = { playerId: null, waiting: [], lockedOut: [], winnerId: null };
  expect(buzzersUsed({ phase: "guessing", coolingDown: [], buzz: none })).toBe(false);
  expect(buzzersUsed({ phase: "guessing", coolingDown: [], buzz: { ...none, playerId: 2 } })).toBe(true);
  expect(buzzersUsed({ phase: "guessing", coolingDown: [], buzz: { ...none, lockedOut: [1] } })).toBe(true);
  expect(buzzersUsed({ phase: "revealed", coolingDown: [1], buzz: { ...none, lockedOut: [1] } })).toBe(false);
});

it("knows whose buzz can be reset, waits after a video's answer included", () => {
  const state = { phase: "guessing" as const, coolingDown: [4], buzz: { playerId: 1, waiting: [2], lockedOut: [3], winnerId: null } };
  expect([1, 2, 3, 4, 5].map((id) => buzzerHeld(state, id))).toEqual([true, true, true, true, false]);
  expect(buzzersUsed({ phase: "guessing", coolingDown: [4], buzz: { playerId: null, waiting: [], lockedOut: [], winnerId: 4 } })).toBe(true);
});

it("leaves a lock held until unlocked out of Reset buzzers, but lets that player be unlocked any time", () => {
  const none = { playerId: null, waiting: [], lockedOut: [], winnerId: null };
  const held = { phase: "revealed" as const, coolingDown: [], buzz: none, buzzLocks: [1], buzzHolds: [1] };
  expect(buzzersUsed({ ...held, phase: "guessing" })).toBe(false);
  expect(buzzersUsed({ ...held, phase: "guessing", buzzLocks: [1, 2] })).toBe(true);
  expect(buzzerHeld(held, 1)).toBe(true);
  expect(buzzersUsed({ ...held, phase: "guessing", buzzedRight: [3] })).toBe(true);
});
