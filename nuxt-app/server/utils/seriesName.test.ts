import { describe, expect, it } from "vitest";
import { extendsName, parentNames, seriesKey } from "./seriesName.ts";

describe("parentNames", () => {
  it.each([
    ["Mob Psycho 100 III", ["Mob Psycho 100", "Mob Psycho"]],
    ["Shingeki no Kyojin Season 3 Part 2", ["Shingeki no Kyojin Season 3", "Shingeki no Kyojin"]],
    ["Black Clover 2nd Season", ["Black Clover"]],
    ["Attack on Titan Final Season Part 2", ["Attack on Titan Final Season", "Attack on Titan"]],
    ["Demon Slayer: Kimetsu no Yaiba Entertainment District Arc", ["Demon Slayer"]],
    ["進撃の巨人 第2期", ["進撃の巨人"]],
    ["Kaguya-sama (TV)", ["Kaguya-sama"]],
  ])("%s", (title, expected) => {
    expect(parentNames(title)).toEqual(expected);
  });

  it("leaves a plain name whole", () => {
    for (const title of ["Re:ZERO", "86", "Naruto", "Kaguya-sama", "Hunter x Hunter"]) expect(parentNames(title)).toEqual([]);
  });
});

describe("seriesKey", () => {
  it("is shared by the seasons and arcs of a show", () => {
    expect(seriesKey("Black Clover Season 2")).toBe(seriesKey("Black Clover"));
    expect(seriesKey("Kimetsu no Yaiba: Yuukaku-hen")).toBe(seriesKey("Kimetsu no Yaiba"));
    expect(seriesKey("One Piece Movie 1")).not.toBe(seriesKey("One Piece"));
  });
});

describe("extendsName", () => {
  it("needs whole words and something after them", () => {
    expect(extendsName("Haikyuu!! To the Top", "Haikyuu!!")).toBe(true);
    expect(extendsName("Haikyuu!!", "Haikyuu!!")).toBe(false);
    expect(extendsName("Narutopia Days", "Naruto")).toBe(false);
    expect(extendsName("Anything", "!!")).toBe(false);
  });
});
