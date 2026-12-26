import { describe, expect, it } from "vitest";
import { parseDeckPatchBody } from "./deckPatch.ts";

describe("parseDeckPatchBody", () => {
  it("accepts a name alone", () => {
    expect(parseDeckPatchBody({ id: 3, name: "Bangers" })).toEqual({ id: 3, name: "Bangers" });
  });

  it.each(["title", "song", "title+song", "title+slot+artist"])("accepts the %s criterion alone", (gradingCriterion) => {
    expect(parseDeckPatchBody({ id: 3, gradingCriterion })).toEqual({ id: 3, gradingCriterion });
  });

  it("accepts a name and a criterion together", () => {
    expect(parseDeckPatchBody({ id: 3, name: "Bangers", gradingCriterion: "title+song" })).toEqual({
      id: 3,
      name: "Bangers",
      gradingCriterion: "title+song",
    });
  });

  it.each([[{}], [null], ["3"], [{ name: "Bangers" }], [{ id: "3", name: "Bangers" }]])(
    "rejects a body with no usable id %j",
    (body) => {
      expect(parseDeckPatchBody(body)).toHaveProperty("error");
    },
  );

  it.each([0, 20, 999])("accepts %i new cards per day", (newCardsPerDay) => {
    expect(parseDeckPatchBody({ id: 3, newCardsPerDay })).toEqual({ id: 3, newCardsPerDay });
  });

  it.each([[-1], [1.5], [1000], ["5"], [null], [Number.NaN]])("rejects %j new cards per day", (newCardsPerDay) => {
    expect(parseDeckPatchBody({ id: 3, newCardsPerDay })).toHaveProperty("error");
  });

  it("rejects a body with neither field", () => {
    expect(parseDeckPatchBody({ id: 3 })).toHaveProperty("error");
  });

  it("rejects a non-string name", () => {
    expect(parseDeckPatchBody({ id: 3, name: 7 })).toHaveProperty("error");
  });

  it.each([["both"], ["slot"], ["slot+song"], ["song+title"], ["Song"], [""], [null], [2]])("rejects criterion %j", (gradingCriterion) => {
    expect(parseDeckPatchBody({ id: 3, gradingCriterion })).toHaveProperty("error");
  });

  it("rejects a bad criterion even alongside a valid name", () => {
    expect(parseDeckPatchBody({ id: 3, name: "Bangers", gradingCriterion: "slot" })).toHaveProperty("error");
  });
});
