import { describe, expect, it } from "vitest";
import { aheadSeconds, clockLabel, gapLabel, jumpTarget } from "./partyVideoCopy";

describe("clockLabel", () => {
  it("shows minutes and seconds, or dashes while unknown", () => {
    expect(clockLabel(0)).toBe("0:00");
    expect(clockLabel(69.9)).toBe("1:09");
    expect(clockLabel(3700)).toBe("61:40");
    expect(clockLabel(null)).toBe("--:--");
    expect(clockLabel(NaN)).toBe("--:--");
  });
});

describe("jumpTarget", () => {
  it("stays inside the video", () => {
    expect(jumpTarget(20, 30, 90)).toBe(50);
    expect(jumpTarget(5, -10, 90)).toBe(0);
    expect(jumpTarget(80, 30, 90)).toBe(90);
    expect(jumpTarget(80, 30, null)).toBe(110);
  });
});

describe("gapLabel", () => {
  it("says which way the copy is off, and by how much", () => {
    expect(gapLabel(100, 20)).toBe("1:20 ahead of the display");
    expect(gapLabel(20, 65.5)).toBe("0:45 behind the display");
    expect(gapLabel(20.6, 20)).toBe("Same spot as the display");
    expect(gapLabel(20, null)).toBe("The display hasn't reported yet");
  });
});

it("takes whole seconds ahead, within reason", () => {
  expect([10, "7", 4.6, 0, -5, 999, "", null, "x", Number.NaN].map(aheadSeconds)).toEqual([10, 7, 5, 0, 0, 120, 0, 0, 0, 0]);
});
