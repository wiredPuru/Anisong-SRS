import { expect, it } from "vitest";
import { moveItem } from "./partySetOrder";

it("moveItem moves up and down, and ignores places outside the list", () => {
  const list = ["a", "b", "c", "d"];
  expect(moveItem(list, 0, 2)).toEqual(["b", "c", "a", "d"]);
  expect(moveItem(list, 3, 0)).toEqual(["d", "a", "b", "c"]);
  for (const [from, to] of [[1, 1], [0, -1], [3, 4]] as const) expect(moveItem(list, from, to)).toBe(list);
  expect(list).toEqual(["a", "b", "c", "d"]);
});
