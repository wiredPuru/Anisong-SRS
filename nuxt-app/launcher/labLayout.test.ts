import { describe, expect, it } from "vitest";
import { defaultLabLayout, labDropSpot, moveLabPanel, parseLabLayout, placeLab, resizeLab, stepLabPanel, type LabLayout } from "./labLayout.ts";

const shape = (layout: LabLayout) => layout.map(({ panels }) => panels.map(({ id }) => id));
const even: LabLayout = [
  { width: 1, panels: [{ id: "display", height: 1 }, { id: "host", height: 1 }] },
  { width: 1, panels: [{ id: "phones", height: 1 }] },
];

describe("parseLabLayout", () => {
  it("keeps a saved layout", () => {
    expect(parseLabLayout(JSON.stringify(even))).toEqual(even);
  });

  it("falls back to the default for anything incomplete or broken", () => {
    const twice = [{ width: 1, panels: [{ id: "host", height: 1 }, { id: "host", height: 1 }, { id: "phones", height: 1 }] }];
    const flat = [{ width: 0, panels: even[0]!.panels }, even[1]];
    for (const raw of [null, "", "{", "null", "[]", "[null]", JSON.stringify(twice), JSON.stringify(flat), JSON.stringify([even[0]])]) {
      expect(parseLabLayout(raw)).toEqual(defaultLabLayout());
    }
  });
});

describe("placeLab", () => {
  it("fills the space, with a divider in every gap", () => {
    const { panels, dividers } = placeLab(even, 1010, 610, 10);
    expect(panels).toEqual({
      display: { x: 0, y: 0, width: 500, height: 300 },
      host: { x: 0, y: 310, width: 500, height: 300 },
      phones: { x: 510, y: 0, width: 500, height: 610 },
    });
    expect(dividers).toEqual([
      { column: 0, row: 0, x: 0, y: 300, width: 500, height: 10 },
      { column: 0, row: null, x: 500, y: 0, width: 10, height: 610 },
    ]);
  });
});

describe("resizeLab", () => {
  const sizes = (layout: LabLayout) => placeLab(layout, 1010, 610, 10).panels;

  it("follows the pointer exactly", () => {
    expect(sizes(resizeLab(even, { column: 0, row: null }, 120, 1010, 610, 10)).display.width).toBeCloseTo(620);
    expect(sizes(resizeLab(even, { column: 0, row: 0 }, -50, 1010, 610, 10)).host.height).toBeCloseTo(350);
  });

  it("stops before a panel gets too small to use", () => {
    expect(sizes(resizeLab(even, { column: 0, row: null }, 9999, 1010, 610, 10)).phones.width).toBeCloseTo(180);
    expect(sizes(resizeLab(even, { column: 0, row: 0 }, -9999, 1010, 610, 10)).display.height).toBeCloseTo(110);
  });

  it("leaves a third column alone", () => {
    const three = moveLabPanel(even, "host", "phones", "left");
    expect(sizes(resizeLab(three, { column: 0, row: null }, 40, 1010, 610, 10)).phones).toEqual(sizes(three).phones);
  });
});

describe("moveLabPanel", () => {
  it("puts the display on the right, above the phones", () => {
    const moved = moveLabPanel(even, "display", "phones", "top");
    expect(shape(moved)).toEqual([["host"], ["display", "phones"]]);
    expect(placeLab(moved, 1010, 610, 10).panels.host).toEqual({ x: 0, y: 0, width: 500, height: 610 });
  });

  it("makes a column of its own at either side", () => {
    expect(shape(moveLabPanel(even, "phones", "display", "left"))).toEqual([["phones"], ["display", "host"]]);
    expect(shape(moveLabPanel(even, "host", "phones", "right"))).toEqual([["display"], ["phones"], ["host"]]);
  });

  it("changes nothing when dropped on itself", () => {
    expect(moveLabPanel(even, "host", "host", "left")).toBe(even);
  });
});

describe("labDropSpot", () => {
  const { panels } = placeLab(even, 1010, 610, 10);

  it("picks the nearest side of the panel under the pointer", () => {
    expect(labDropSpot(panels, "display", 760, 40)).toEqual({ target: "phones", side: "top" });
    expect(labDropSpot(panels, "display", 1000, 300)).toEqual({ target: "phones", side: "right" });
  });

  it("has nowhere to go over itself or outside", () => {
    expect(labDropSpot(panels, "display", 100, 100)).toBeNull();
    expect(labDropSpot(panels, "display", 2000, 100)).toBeNull();
  });
});

describe("stepLabPanel", () => {
  it("reorders a column", () => {
    expect(shape(stepLabPanel(even, "display", "down"))).toEqual([["host", "display"], ["phones"]]);
    expect(stepLabPanel(even, "display", "up")).toBe(even);
  });

  it("steps out of a column, then into the next one", () => {
    const out = stepLabPanel(even, "display", "right");
    expect(shape(out)).toEqual([["host"], ["display"], ["phones"]]);
    expect(shape(stepLabPanel(out, "display", "right"))).toEqual([["host"], ["phones", "display"]]);
    expect(stepLabPanel(out, "phones", "right")).toBe(out);
  });
});
