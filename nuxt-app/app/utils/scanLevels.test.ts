import { expect, it } from "vitest";
import { scanLevelsSummary, toggleScanLevel } from "./scanLevels.ts";

it("ticks and unticks a difficulty, keeping the order", () => {
  expect(toggleScanLevel(["medium", "hard"], "easy")).toEqual(["easy", "medium", "hard"]);
  expect(toggleScanLevel(["medium", "hard"], "hard")).toEqual(["medium"]);
});

it("says which shows are scanned", () => {
  expect(scanLevelsSummary(["medium", "hard"])).toBe("Medium and Hard shows only");
  expect(scanLevelsSummary(["easy", "medium", "hard"])).toBe("every difficulty");
  expect(scanLevelsSummary([])).toContain("nothing is scanned");
});
