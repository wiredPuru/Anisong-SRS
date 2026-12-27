import { expect, it } from "vitest";
import { parseScoreInput } from "./partyScoreInput";

it("reads a score, and adds up a sum", () => {
  const cases: [string, number | null][] = [["12", 12], [" 0 ", 0], ["-3", -3], ["8+4", 12], ["8 + 4 - 2", 10], ["\u22125", -5], ["", null], ["8+", null], ["1.5", null], ["ten", null], ["100000", null]];
  for (const [text, score] of cases) expect(parseScoreInput(text), text).toBe(score);
});
