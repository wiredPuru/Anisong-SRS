import { describe, expect, it } from "vitest";
import { finaleTimes, winnerSize } from "./partyFinale";

const standings = (...scores: number[]) => scores.map((score) => ({ score, rank: scores.indexOf(score) + 1 }));

describe("finaleTimes", () => {
  it("lands the last place first and the winner last, after the longest wait", () => {
    const { at, winnerAt, done } = finaleTimes(standings(9, 7, 5, 2, 1));
    expect(Object.entries(at).sort((a, b) => a[1] - b[1]).map(([rank]) => Number(rank))).toEqual([5, 4, 3, 2, 1]);
    expect(winnerAt).toBe(at[1]);
    expect(done).toBe(winnerAt);
    expect(at[1]! - at[2]!).toBeGreaterThan(at[2]! - at[3]!);
    expect(at[2]! - at[3]!).toBeGreaterThan(at[4]! - at[5]!);
  });

  it("lands ties together", () => {
    expect(Object.keys(finaleTimes(standings(5, 5, 1)).at)).toEqual(["1", "3"]);
  });

  it("does not drag on with a full room", () => {
    expect(finaleTimes(standings(...Array.from({ length: 20 }, (_, i) => 20 - i))).done).toBeLessThan(13_000);
  });

  it("has no winner without a point", () => {
    expect(finaleTimes(standings(0, 0))).toMatchObject({ at: { 1: 700 }, winnerAt: null });
    expect(finaleTimes([])).toEqual({ at: {}, winnerAt: null, done: 700 });
  });
});

describe("winnerSize", () => {
  it("gives a short name the full size and shrinks long or wide ones to fit", () => {
    const short = winnerSize(["Mika"]);
    expect(winnerSize([])).toBe(short);
    expect(winnerSize(["A name as long as allowed"])).toBeLessThan(short / 2);
    expect(winnerSize(["みかんのうたひめさま"])).toBeLessThan(winnerSize(["abcdefghij"]));
  });

  it("makes room for a shared first place, down to a readable size", () => {
    expect(winnerSize(["Mika", "Sora", "Ren", "Yui"])).toBeCloseTo(4.17, 1);
    expect(winnerSize(Array.from({ length: 20 }, () => "Mika"))).toBe(2.4);
  });
});
