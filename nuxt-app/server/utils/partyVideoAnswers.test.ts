import { describe, expect, it } from "vitest";
import { answerSlot, hasTimes, joinAnswers, longestWord, parseAnswerReply, pickMatch, similarity, timeAnswers, type MatchCandidate, type TimedVideoAnswer, type VideoAnswer } from "./partyVideoAnswers.ts";

const read = (answer: Partial<VideoAnswer>): VideoAnswer => ({ anime: null, type: null, number: null, song: null, artist: null, ...answer });
const framed = (answer: Partial<VideoAnswer>, first: number | null = null, last: number | null = null) => ({ ...read(answer), first, last });
const timed = (start: number, end: number, answer: Partial<VideoAnswer>): TimedVideoAnswer => ({ ...read(answer), start, end });
const song = (aniListId: number, anime: string, themeSlot: string, title: string, artistName: string): MatchCandidate => ({ aniListId, animeTitles: [anime], themeSlot, songTitles: [title], artistName });

describe("parseAnswerReply", () => {
  it("reads the list out of the reply and drops what names nothing", () => {
    const text = 'Here:\n```json\n[{"first":3,"last":5,"anime":" GOLDEN  BOY ","type":"OP","number":null,"song":"Opening","artist":"X"},{"anime":null,"song":""},{"anime":"A","type":"Theme","number":-1,"first":0,"last":"x"}]\n```';
    expect(parseAnswerReply(text)).toEqual([framed({ anime: "GOLDEN BOY", type: "OP", song: "Opening", artist: "X" }, 3, 5), framed({ anime: "A" })]);
    expect(parseAnswerReply("[]")).toEqual([]);
    expect(parseAnswerReply("no answers")).toBeNull();
    expect(parseAnswerReply("[{]")).toBeNull();
  });
});

it("splits a song line copied whole and drops the quotes", () => {
  const line = (song: string, artist: string | null = null) => {
    const { song: title, artist: by } = parseAnswerReply(JSON.stringify([{ song, artist }]))![0]!;
    return [title, by];
  };
  expect(line("`Lion` by May`n Megumi Nakajima")).toEqual(["Lion", "May`n Megumi Nakajima"]);
  expect(line("\u201CScramble\u201D", "Yui Horie")).toEqual(["Scramble", "Yui Horie"]);
  expect(line("Stand by Me")).toEqual(["Stand by Me", null]);
  expect(line("Drivin` through the Night", "move")).toEqual(["Drivin` through the Night", "move"]);
});

describe("timeAnswers", () => {
  it("turns frame numbers into seconds of the video", () => {
    expect(timeAnswers([framed({ anime: "A" }, 11, 14), framed({ anime: "B" }, 60, 60)], 60, 120, 2)).toEqual([timed(140, 148, { anime: "A" }), timed(238, 240, { anime: "B" })]);
  });

  it("keeps the order when a number is missing, too high, or goes back", () => {
    const answers = [framed({ anime: "A" }, 5, 7), framed({ anime: "B" }), framed({ anime: "C" }, 2, 1), framed({ anime: "D" }, 9, 99)];
    expect(timeAnswers(answers, 10, 0, 2).map(({ start, end }) => [start, end])).toEqual([[8, 14], [12, 14], [12, 14], [16, 20]]);
  });
});

it("knows a reading without times", () => {
  expect(hasTimes([timed(1, 2, { anime: "A" })])).toBe(true);
  expect(hasTimes([read({ anime: "A" })])).toBe(false);
});

describe("joinAnswers", () => {
  it("counts an answer cut in two once, keeping the fuller reading and the whole time", () => {
    const full = { anime: "Naruto", song: "Blue Bird", artist: "Ikimono-gakari" };
    const next = timed(130, 136, { anime: "Bleach" });
    expect(joinAnswers([[timed(116, 120, { anime: "NARUTO" })], [timed(120, 124, full), next]])).toEqual([timed(116, 124, full), next]);
  });

  it("keeps two songs of one show in a row", () => {
    const [a, b] = [timed(1, 2, { anime: "Naruto", song: "Blue Bird" }), timed(3, 4, { anime: "Naruto", song: "Haruka Kanata" })];
    expect(joinAnswers([[a], [b]])).toEqual([a, b]);
    expect(joinAnswers([[a, a]])).toHaveLength(2);
  });
});

describe("similarity", () => {
  it("ignores case and punctuation, forgives a slip, and tells songs apart", () => {
    expect(similarity("GINTAMA°", "Gintama'")).toBe(1);
    expect(similarity("Kimi + Nazo + Watashi de JUMP!!", "Kimi + Nazo + Watashi de JUNP!!")).toBeGreaterThan(0.8);
    expect(similarity("Again", "Blue Bird")).toBeLessThan(0.2);
    expect(similarity(null, "x")).toBe(0);
  });
});

describe("pickMatch", () => {
  const again = song(1, "Fullmetal Alchemist: Brotherhood", "OP1", "Again", "YUI");
  const otherAgain = song(2, "Hibike! Euphonium", "ED1", "Again", "Someone");

  it("takes the song whose show or artist agrees", () => {
    expect(pickMatch(read({ anime: "Hagane no Renkinjutsushi", song: "again", artist: "YUI" }), [otherAgain, again])?.match).toBe(again);
    expect(pickMatch(read({ anime: "Clannad", song: "Again", artist: "Nobody" }), [otherAgain, again])).toBeNull();
  });

  it("uses the opening number for a song used by several seasons or titled another way", () => {
    const first = song(1, "Show", "OP1", "Song", "A");
    const second = song(1, "Show", "OP2", "Song", "A");
    expect(pickMatch(read({ anime: "Show", type: "OP", number: 2, song: "Song", artist: "A" }), [first, second])?.match).toBe(second);
    expect(pickMatch(read({ anime: "Show", type: "OP", number: 2, song: "Another spelling", artist: "A" }), [first, second])?.match).toBe(second);
    expect(pickMatch(read({ anime: "Show", type: "OP", number: 2, song: "Another spelling", artist: "Other Band" }), [second])).toBeNull();
    expect(pickMatch(read({ anime: "Show II", type: "OP", number: 2 }), [second])).toBeNull();
  });

  it("goes by show and number when no song is shown, unless two shows share the title", () => {
    const opening = song(1, "Gintama", "OP1", "Pray", "Tommy");
    expect(pickMatch(read({ anime: "GINTAMA", type: "OP" }), [opening])?.match).toBe(opening);
    expect(pickMatch(read({ anime: "GINTAMA" }), [opening])).toBeNull();
    expect(pickMatch(read({ anime: "GINTAMA", type: "OP" }), [opening, song(2, "Gintama°", "OP1", "Day x Day", "Blue Encount")])).toBeNull();
  });

  it("keeps the first of equal candidates", () => {
    expect(pickMatch(read({ anime: "Hibike! Euphonium", song: "Again" }), [otherAgain, { ...otherAgain }])?.match).toBe(otherAgain);
  });
});

it("names the slot as far as the video did", () => {
  expect(answerSlot(read({ type: "OP", number: 4 }))).toBe("OP4");
  expect(answerSlot(read({ type: "ED" }))).toBe("ED");
  expect(answerSlot(read({ type: "IN", number: 2 }))).toBe("IN");
  expect(answerSlot(read({}))).toBeNull();
});

it("finds a title's longest word", () => {
  expect(longestWord("ABENOBASHI MAHOU\u2606 SHOUTENGAI")).toBe("ABENOBASHI");
  expect(longestWord("K-ON!")).toBeNull();
  expect(longestWord(null)).toBeNull();
});
