import { describe, expect, it } from "vitest";
import { answerReadiness, markToggles, numberScoringLine, parsePointsInput, POINT_GROUPS, pointValue, typedLines, typedText, withPointValue } from "./partyMarks";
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
    const host = sampleHostState({ points: { ...base.points, answers }, marks: { 1: { slot: 1 } }, choices, choiceWorth: { 1: 1 } });
    expect(markToggles(host, 1).map(({ mark }) => mark)).toEqual(["anime", "slot", "song", "choice"]);
  });

  it("is empty with no song", () => {
    expect(markToggles(sampleHostState({ index: -1 }), 1)).toEqual([]);
  });
});

it("lists only the boxes that were filled in", () => {
  expect(typedLines({ anime: "Naruto", slot: "", song: "", artist: "Aimer" })).toEqual([{ label: "Anime", text: "Naruto" }, { label: "Artist", text: "Aimer" }]);
  expect(typedLines(undefined)).toEqual([]);
  expect(typedLines({ anime: "", slot: "ED2", song: "", artist: "" })).toEqual([{ label: "OP/ED", text: "Ending 2" }]);
  expect(typedText("slot", "IN")).toBe("Insert");
  expect(typedText("song", "OP1")).toBe("OP1");
});

it("reads whole points from 0 to 100", () => {
  expect(["0", " 12 ", "100", "101", "-1", "1.5", ""].map(parsePointsInput)).toEqual([0, 12, 100, null, null, null, null]);
});

it("counts who is ready out of the phones still connected", () => {
  const player = (id: number, phone: boolean, connected: boolean) => ({ id, name: `P${id}`, score: 0, phone, connected, teamId: null });
  const base = sampleHostState();
  const scoreboard = { ...base.scoreboard, players: [player(1, true, true), player(2, true, true), player(3, true, false), player(4, true, false), player(5, false, false)] };
  const host = sampleHostState({ scoreboard, typingEnabled: true, phase: "guessing", choices: null, choicesLoading: false, typedReady: [1, 3] });
  expect(answerReadiness(host)).toEqual({ ready: [1, 3], total: 3 });
  expect(answerReadiness({ ...host, phase: "revealed" })).toBeNull();
  expect(answerReadiness({ ...host, typingEnabled: false })).toBeNull();
  const choices = { category: "year" as const, question: "?", options: [], correct: 2000, guess: null, source: null };
  expect(answerReadiness({ ...host, typingEnabled: false, choices, choicePicks: { 2: 1999 } })).toEqual({ ready: [2], total: 2 });
});

it("reads and changes every value on the Points panel without touching the others", () => {
  const { points } = sampleHostState();
  for (const { path, rows } of POINT_GROUPS) {
    for (const { id } of rows) {
      const changed = withPointValue(points, path, id, 42);
      expect(pointValue(changed, path, id)).toBe(42);
      expect(withPointValue(changed, path, id, pointValue(points, path, id))).toEqual(points);
    }
  }
});

it("tells phones only what a guess can earn", () => {
  expect(numberScoringLine({ exact: 2, closest: 1, near: 0, within: 5 })).toBe("Points: right on 2, closest 1");
  expect(numberScoringLine({ exact: 0, closest: 0, near: 3, within: 5 })).toBe("Points: within 5 off 3");
});
