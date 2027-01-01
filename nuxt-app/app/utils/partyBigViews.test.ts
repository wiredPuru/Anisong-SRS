import { describe, expect, it } from "vitest";
import { bigViewForKey, bigViewForPanel, opensBigView } from "./partyBigViews";

describe("big views", () => {
  it("finds a view by its letter in either case", () => {
    expect(["Q", "i", "S", "C", "F", "b", ""].map(bigViewForKey)).toEqual(["queue", "songInfo", "scoreboard", "controls", "phones", null, null]);
  });

  it("puts the controls and effects in one view, and gives other panels none", () => {
    expect((["pinned", "transport", "effects", "queue", "addSongs"] as const).map(bigViewForPanel)).toEqual(["controls", "controls", "controls", "queue", null]);
  });
});

describe("opensBigView", () => {
  /** An element inside ones matching `inside`, holding `text`. */
  const element = (inside: string[], text = "") => ({
    closest: (selector: string) => (selector.split(", ").some((part) => inside.includes(part)) ? {} : null),
    childNodes: [{ nodeType: 3, textContent: text }],
  }) as unknown as Element;

  it("opens from a title, even one that folds its panel, and from empty space", () => {
    expect(opensBigView(element(["h2"], "Queue"))).toBe(true);
    expect(opensBigView(element(["h2", "button"], "Effects"))).toBe(true);
    expect(opensBigView(element([], "\n  "))).toBe(true);
  });

  it("does not open from a control, the gaps in a player's row, or text", () => {
    for (const inside of ["button", "input", "label", "li", "a"]) expect(opensBigView(element([inside]))).toBe(false);
    expect(opensBigView(element([], "Gurenge"))).toBe(false);
  });
});
