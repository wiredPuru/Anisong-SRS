import { describe, expect, it } from "vitest";
import { clampPanelHeight, MAX_PANEL_PX, MIN_PANEL_PX, parsePanelHeights, withPanelHeight } from "./partyPanelHeights";

describe("clampPanelHeight", () => {
  it("keeps a height usable and whole", () => {
    expect(clampPanelHeight(300.4)).toBe(300);
    expect(clampPanelHeight(-50)).toBe(MIN_PANEL_PX);
    expect(clampPanelHeight(99999)).toBe(MAX_PANEL_PX);
  });
});

describe("parsePanelHeights", () => {
  it("reads saved heights, clamped", () => {
    expect(parsePanelHeights('{"queue":420,"effects":3}')).toEqual({ queue: 420, effects: MIN_PANEL_PX });
  });

  it("drops unknown panels and anything but numbers", () => {
    expect(parsePanelHeights('{"nope":200,"toString":200,"queue":"300","effects":null}')).toEqual({});
  });

  it("falls back to no heights on anything unreadable", () => {
    for (const raw of [null, "", "{", "[300]", "5", "null"]) expect(parsePanelHeights(raw)).toEqual({});
  });
});

describe("withPanelHeight", () => {
  it("sets one panel and leaves the rest", () => {
    expect(withPanelHeight({ queue: 400 }, "effects", 250)).toEqual({ queue: 400, effects: 250 });
  });

  it("forgets a panel's height on null", () => {
    expect(withPanelHeight({ queue: 400, effects: 250 }, "queue", null)).toEqual({ effects: 250 });
  });
});
