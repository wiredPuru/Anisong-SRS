import { expect, it } from "vitest";
import { editRuleColors, paintRules, ruleRuns, validColors } from "./partyRules.ts";

const green = "#70e59c";
const text = "+2 anime\n+1 song";
const first = paintRules(text, [], 0, 2, green);

it("colors only the selection and can reset or recolor part of it", () => {
  expect(ruleRuns(text, first)).toEqual([{ text: "+2", color: green }, { text: " anime\n+1 song" }]);
  const split = paintRules(text, first, 1, 2, "#ff0000");
  expect(paintRules(text, split, 1, 2, green)).toEqual(first);
  expect(paintRules(text, split, 0, 2, "")).toEqual([]);
});

it("keeps offsets through typing, replacement and deletion", () => {
  expect(editRuleColors(text, "🎤 " + text, 3, first)).toEqual([{ start: 3, end: 5, color: green }]);
  expect(editRuleColors(text, text.replace("2", "10"), 3, first)).toEqual([{ start: 0, end: 3, color: green }]);
  expect(editRuleColors(text, text.slice(2), 0, first)).toEqual([]);
  expect(editRuleColors(text, "++2 anime\n+1 song", 1, first)).toEqual([{ start: 1, end: 3, color: green }]);
});

it("validates sorted, non-overlapping hex colors", () => {
  expect(validColors(first, 2)).toBe(true);
  expect(validColors(first, 1)).toBe(false);
  expect(validColors([...first, ...first], 2)).toBe(false);
  expect(validColors([{ start: 0, end: 1, color: "url(bad)" }], 2)).toBe(false);
});
