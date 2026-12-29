import { describe, expect, it } from "vitest";
import { drawTeams, funTeamNames, teamSizes } from "./partyTeamDraw.ts";

/** Repeatable randomness. */
function dice(seed: number): () => number {
  let at = seed;
  return () => {
    at = (at * 1664525 + 1013904223) >>> 0;
    return at / 2 ** 32;
  };
}
const people = (...scores: number[]) => scores.map((score, n) => ({ id: n + 1, score }));
const together = (teams: number[][], a: number, b: number) => teams.some((team) => team.includes(a) && team.includes(b));

describe("teamSizes", () => {
  it("puts one leftover in a team, and more in a team of their own", () => {
    expect(teamSizes(5, 2)).toEqual([3, 2]);
    expect(teamSizes(7, 3)).toEqual([4, 3]);
    expect(teamSizes(8, 3)).toEqual([3, 3, 2]);
    expect(teamSizes(6, 4)).toEqual([4, 2]);
  });

  it("always makes two teams, with nobody alone from four players up", () => {
    expect([teamSizes(2, 2), teamSizes(3, 2), teamSizes(4, 4), teamSizes(5, 4), teamSizes(3, 5)]).toEqual([[1, 1], [2, 1], [2, 2], [3, 2], [2, 1]]);
    for (let players = 4; players <= 20; players += 1) {
      for (let size = 2; size <= 10; size += 1) {
        const sizes = teamSizes(players, size);
        expect(sizes.reduce((sum, n) => sum + n, 0)).toBe(players);
        expect(sizes.length).toBeGreaterThan(1);
        expect(sizes.length).toBeLessThanOrEqual(10);
        expect(Math.min(...sizes)).toBeGreaterThan(1);
      }
    }
  });
});

describe("drawTeams", () => {
  it("puts everyone in exactly one team", () => {
    const teams = drawTeams(people(3, 0, 8, 1, 4, 4, 9), 2, { random: dice(1) });
    expect(teams.flat().sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(teams.map((team) => team.length).sort()).toEqual([2, 2, 3]);
  });

  it("mostly keeps the two leaders apart, but not always", () => {
    const random = dice(7);
    const paired = Array.from({ length: 200 }, () => together(drawTeams(people(20, 20, 0, 0), 2, { random }), 1, 2)).filter(Boolean).length;
    expect(paired).toBeLessThan(20);
    const milder = Array.from({ length: 200 }, () => together(drawTeams(people(20, 14, 8, 0), 2, { random }), 1, 2)).filter(Boolean).length;
    expect(milder).toBeGreaterThan(0);
    expect(milder).toBeLessThan(60);
  });

  it("avoids the last event's pairings when there is another way", () => {
    const last = [[1, 2], [3, 4]];
    for (let seed = 0; seed < 30; seed += 1) {
      const teams = drawTeams(people(0, 0, 0, 0), 2, { last, random: dice(seed) });
      expect(together(teams, 1, 2) || together(teams, 3, 4)).toBe(false);
    }
    expect(drawTeams(people(5, 1), 2, { last: [[1], [2]] })).toHaveLength(2);
  });

  it("changes the teams on a reshuffle, unless there is only one way", () => {
    const now = [[1, 2], [3, 4]];
    for (let seed = 0; seed < 30; seed += 1) expect(together(drawTeams(people(0, 0, 0, 0), 2, { not: now, random: dice(seed) }), 1, 2)).toBe(false);
    expect(drawTeams(people(0, 0), 2, { not: [[1], [2]] }).flat().sort()).toEqual([1, 2]);
  });
});

it("makes up a different name for each team", () => {
  const names = funTeamNames(10, dice(3));
  expect(new Set(names.flatMap((name) => name.split(" ")[0])).size).toBe(10);
  expect(names.every((name) => name.length <= 24)).toBe(true);
});
