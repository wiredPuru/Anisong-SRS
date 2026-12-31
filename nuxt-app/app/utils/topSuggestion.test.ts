import { describe, expect, it } from "vitest";
import { exactSuggestion, topSuggestion } from "./topSuggestion";

const names = [["Bleach: Sennen Kessen-hen", null], ["BLEACH", "ブリーチ"]];

describe("topSuggestion", () => {
  it("highlights the first suggestion", () => {
    expect(topSuggestion("blea", names)).toBe(0);
  });

  it("highlights nothing without suggestions or text", () => {
    expect(topSuggestion("blea", [])).toBe(-1);
    expect(topSuggestion("  ", names)).toBe(-1);
  });

  it("leaves a name typed in full alone, wherever it is in the list", () => {
    expect(topSuggestion("bleach", names)).toBe(-1);
    expect(topSuggestion("ブリーチ", names)).toBe(-1);
    expect(exactSuggestion("Bleach", names)).toBe(1);
    expect(exactSuggestion("blea", names)).toBe(-1);
  });
});
