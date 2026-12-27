import { expect, it } from "vitest";
import { buzzedFirst, buzzersUsed, buzzLine } from "./partyBuzzOrder";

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
  expect(buzzersUsed({ phase: "guessing", buzz: none })).toBe(false);
  expect(buzzersUsed({ phase: "guessing", buzz: { ...none, playerId: 2 } })).toBe(true);
  expect(buzzersUsed({ phase: "guessing", buzz: { ...none, lockedOut: [1] } })).toBe(true);
  expect(buzzersUsed({ phase: "revealed", buzz: { ...none, lockedOut: [1] } })).toBe(false);
});
