import { expect, it } from "vitest";
import { describeSharedToday, otherDeckNames, type SharedSong } from "./sharedToday";

const song = (cardId: number, label: string, parts: SharedSong["parts"] = ["title"]): SharedSong => ({
  cardId, songTitle: "S", animeTitle: "A", themeSlot: "OP1", parts, alsoIn: [{ label, criterion: "title" }],
});
const deck = (startedToday: number, sharedToday: SharedSong[], day: unknown = null) => ({ label: "Mine", startedToday, sharedToday, day });

it("adds up to what is missing from the daily number", () => {
  expect(describeSharedToday(deck(3, [1, 2, 3].map((id) => song(id, "Other"))))).toBe("3 already started today, also in Other");
  expect(describeSharedToday(deck(9, [song(1, "Other")]))).toBe("9 started today, 1 also in Other");
  expect(describeSharedToday(deck(2, [song(1, "Other", ["title", "artist"])]))).toBe("2 already started today, also in Other");
  expect(describeSharedToday(deck(2, [song(1, "Other"), song(2, "Third")]))).toBe("2 already started today, also in 2 other decks");
});

it("stays quiet when no other deck has a part in it", () => {
  expect(describeSharedToday(deck(4, []))).toBeNull();
  expect(describeSharedToday(deck(9, [song(1, "Other")], { studied: 9 }))).toBeNull();
  expect(describeSharedToday(deck(1, [song(1, "Other")], { studied: 1 }))).not.toBeNull();
});

it("tells another version of the same deck by its grading", () => {
  expect(otherDeckNames("Mine", song(1, "Mine"))).toEqual(["Mine (Anime title)"]);
});
