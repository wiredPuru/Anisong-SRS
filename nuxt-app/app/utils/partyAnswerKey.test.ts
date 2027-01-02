import { expect, it } from "vitest";
import { answerDetails, answerTitle, currentAnswer, questionStart, readLabel, revealLabel, type VideoKeyAnswer } from "./partyAnswerKey";

const answer = (start: number, end: number, rest: Partial<VideoKeyAnswer> = {}): VideoKeyAnswer => ({ anime: "Show", type: "OP", number: 2, song: "Song", artist: "Band", start, end, ...rest });
const key = [answer(20, 28), answer(36, 42)];

it("keeps an answer until it has left the screen, then moves to the next", () => {
  expect([0, 20, 27.9, 28, 41, 42].map((seconds) => currentAnswer(key, seconds))).toEqual([0, 0, 0, 1, 1, -1]);
  expect(currentAnswer([], 5)).toBe(-1);
});

it("starts a question once the answer before it has gone", () => {
  expect([0, 1].map((i) => questionStart(key, i))).toEqual([0, 28]);
  expect(currentAnswer(key, questionStart(key, 1))).toBe(1);
});

it("counts down to the answer", () => {
  expect(revealLabel(key[0]!, 11.2)).toBe("Shown in 0:09");
  expect(revealLabel(key[0]!, 20)).toBe("On screen now");
});

it("names what the video showed and nothing more", () => {
  expect(answerDetails(key[0]!)).toBe("OP2 · Song · Band");
  expect(answerDetails(answer(0, 1, { type: "IN", artist: null }))).toBe("Insert · Song");
  expect(answerDetails(answer(0, 1, { type: null, number: null, song: null, artist: null }))).toBe("");
  const songOnly = answer(0, 1, { anime: null, number: null });
  expect([answerTitle(songOnly), answerDetails(songOnly)]).toEqual(["Song", "OP · Band"]);
});

it("says how far a reading is", () => {
  expect(readLabel({ step: "waiting", percent: 0 })).toBe("Waiting for another video to be read");
  expect(readLabel({ step: "reading", percent: 40 })).toBe("Reading the answers · 40%");
});
