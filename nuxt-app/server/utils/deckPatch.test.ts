import { describe, expect, it } from "vitest";
import { parseDeckPatchBody } from "./deckPatch.ts";

describe("parseDeckPatchBody", () => {
  it("accepts an id and a name", () => {
    expect(parseDeckPatchBody({ id: 3, name: "Bangers" })).toEqual({ id: 3, name: "Bangers" });
  });

  it.each([[{}], [null], ["3"], [{ name: "Bangers" }], [{ id: "3", name: "Bangers" }], [{ id: 3 }], [{ id: 3, name: 7 }]])("rejects %j", (body) => {
    expect(parseDeckPatchBody(body)).toHaveProperty("error");
  });
});
