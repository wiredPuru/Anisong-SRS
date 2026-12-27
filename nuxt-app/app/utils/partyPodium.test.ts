import { describe, expect, it } from "vitest";
import { splitPodium } from "./partyPodium";

const standings = (...scores: number[]) => scores.map((score, i) => ({ id: i + 1, rank: i + 1, name: `P${i + 1}`, score }));

describe("splitPodium", () => {
  it("puts the top three on it and lists the rest", () => {
    const { podium, rest } = splitPodium(standings(9, 5, 3, 1));
    expect(podium.map((p) => p.id)).toEqual([1, 2, 3]);
    expect(rest.map((p) => p.id)).toEqual([4]);
  });
  it("leaves off anyone without a point", () => {
    expect(splitPodium(standings(2, 0, 0)).podium).toHaveLength(1);
    expect(splitPodium(standings(0, 0))).toMatchObject({ podium: [], rest: [{ id: 1 }, { id: 2 }] });
    expect(splitPodium([])).toEqual({ podium: [], rest: [] });
  });
});
