import { describe, expect, it } from "vitest";
import { markToggles, parsePointsInput, typedLines } from "./partyMarks";
import { sampleHostState } from "./testing/partyHostState";

describe("markToggles", () => {
  it("lists the four categories with this player's stake applied", () => {
    const host = sampleHostState({ marks: { 1: { song: 2 } }, stake: { multiplier: 3, risk: false, playerId: 1 } });
    expect(markToggles(host, 1).map(({ mark, on, points }) => [mark, on, points])).toEqual([["anime", false, 3], ["slot", false, 3], ["song", true, 2], ["artist", false, 3]]);
    expect(markToggles(host, 2).every(({ on, points }) => !on && points === 1)).toBe(true);
  });

  it("hides what is worth nothing unless it is marked, and shows multiple choice while one is asked", () => {
    const base = sampleHostState();
    const answers = { ...base.points.answers, slot: 0, artist: 0 };
    const choices = { category: "year" as const, question: "?", options: [], correct: 2000, guess: null, source: null };
    const host = sampleHostState({ points: { ...base.points, answers }, marks: { 1: { slot: 1 } }, choices });
    expect(markToggles(host, 1).map(({ mark }) => mark)).toEqual(["anime", "slot", "song", "choice"]);
  });

  it("is empty with no song", () => {
    expect(markToggles(sampleHostState({ index: -1 }), 1)).toEqual([]);
  });
});

it("lists only the boxes that were filled in", () => {
  expect(typedLines({ anime: "Naruto", song: "", artist: "Aimer" })).toEqual([{ label: "Anime", text: "Naruto" }, { label: "Artist", text: "Aimer" }]);
  expect(typedLines(undefined)).toEqual([]);
});

it("reads whole points from 0 to 100", () => {
  expect(["0", " 12 ", "100", "101", "-1", "1.5", ""].map(parsePointsInput)).toEqual([0, 12, 100, null, null, null, null]);
});
