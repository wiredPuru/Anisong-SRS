import { expect, it } from "vitest";
import { createSeriesIndex, titleSeries } from "./seriesIndex.ts";

it("puts seasons in one series through the shows between them", () => {
  const index = createSeriesIndex();
  index.add(30, [20]);
  index.add(10, [20]);
  expect(index.keyOf(30)).toBe(index.keyOf(10));
  expect(index.keyOf(99)).not.toBe(index.keyOf(10));
  expect([index.knows(10), index.knows(20)]).toEqual([true, false]);
  expect(index.unknownRelated([10, 30])).toEqual([20]);
});

it("handles shows that name each other", () => {
  const index = createSeriesIndex();
  index.add(1, [2]);
  index.add(2, [1, 3]);
  index.add(3, [2, 1]);
  expect(new Set([1, 2, 3].map(index.keyOf)).size).toBe(1);
});

it.each([
  ["Yuru Yuri♪♪", "Yuru Yuri"],
  ["Shingeki no Kyojin Season 3 Part 2", "Shingeki no Kyojin: The Final Season"],
  ["Mob Psycho 100 II", "Mob Psycho 100"],
  ["Megalobox 2: Nomad", "Megalobox"],
  ["K-ON! Movie", "K-ON!!"],
  ["Lucky☆Star OVA", "Lucky☆Star"],
])("%s and %s share a name", (a, b) => {
  expect(titleSeries(a)).toBe(titleSeries(b));
});

it("keeps different shows apart by title", () => {
  expect(titleSeries("Fate/Zero")).not.toBe(titleSeries("Fate/Apocrypha"));
  expect(titleSeries("Re:Zero kara Hajimeru Isekai Seikatsu")).not.toBe(titleSeries("Re:Creators"));
  expect(titleSeries("Special A")).not.toBe(titleSeries("A"));
});

it("joins seasons by title before anything is looked up", () => {
  const index = createSeriesIndex();
  index.addTitle(5, "Yuru Yuri");
  index.addTitle(6, "Yuru Yuri♪♪");
  expect(index.keyOf(5)).toBe(index.keyOf(6));
});
