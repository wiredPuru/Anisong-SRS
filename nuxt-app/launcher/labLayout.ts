export const LAB_PANELS = ["display", "host", "phones"] as const;
export type LabPanel = (typeof LAB_PANELS)[number];
/** Columns left to right, each a stack of panels. Widths and heights are shares, not pixels. */
export type LabLayout = { width: number; panels: { id: LabPanel; height: number }[] }[];
export type LabSide = "left" | "right" | "top" | "bottom";
export interface LabRect { x: number; y: number; width: number; height: number }
/** The gap between two columns, or between two panels of one column when `row` is set. */
export interface LabDivider extends LabRect { column: number; row: number | null }

const MIN_WIDTH = 180;
const MIN_HEIGHT = 110;

export function defaultLabLayout(): LabLayout {
  return [
    { width: 1.35, panels: [{ id: "display", height: 1 }, { id: "host", height: 1.15 }] },
    { width: 1, panels: [{ id: "phones", height: 1 }] },
  ];
}

const isShare = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** A saved layout, or the default unless it holds every panel exactly once. */
export function parseLabLayout(raw: string | null): LabLayout {
  try {
    const layout = JSON.parse(raw ?? "") as LabLayout;
    const ids = layout.flatMap(({ panels }) => panels.map(({ id }) => id));
    const whole = ids.length === LAB_PANELS.length && LAB_PANELS.every((id) => ids.includes(id));
    if (whole && layout.every(({ width, panels }) => isShare(width) && panels.length && panels.every(({ height }) => isShare(height)))) return layout;
  } catch {
    // Nothing saved, or unreadable.
  }
  return defaultLabLayout();
}

/** Splits a length by shares, with a gap between the parts. */
function split(shares: number[], length: number, gap: number): { at: number; size: number }[] {
  const room = Math.max(0, length - gap * (shares.length - 1));
  const total = shares.reduce((sum, share) => sum + share, 0);
  let at = 0;
  return shares.map((share) => {
    const part = { at, size: (room * share) / total };
    at += part.size + gap;
    return part;
  });
}

export function placeLab(layout: LabLayout, width: number, height: number, gap: number): { panels: Record<LabPanel, LabRect>; dividers: LabDivider[] } {
  const panels = {} as Record<LabPanel, LabRect>;
  const dividers: LabDivider[] = [];
  split(layout.map((column) => column.width), width, gap).forEach((across, column) => {
    if (column) dividers.push({ column: column - 1, row: null, x: across.at - gap, y: 0, width: gap, height });
    const stack = layout[column]!.panels;
    split(stack.map((panel) => panel.height), height, gap).forEach((down, row) => {
      if (row) dividers.push({ column, row: row - 1, x: across.at, y: down.at - gap, width: across.size, height: gap });
      panels[stack[row]!.id] = { x: across.at, y: down.at, width: across.size, height: down.size };
    });
  });
  return { panels, dividers };
}

/** Moves `by` pixels from the second share to the first, leaving both at least `min` where there is room. */
function shift(first: number, second: number, by: number, pixelsPerShare: number, min: number): [number, number] {
  const both = first + second;
  const least = Math.min(min / pixelsPerShare, both / 2);
  const next = Math.min(both - least, Math.max(least, first + by / pixelsPerShare));
  return [next, both - next];
}

/** Drags a divider by a number of pixels; only the panels on its two sides change size. */
export function resizeLab(layout: LabLayout, { column, row }: Pick<LabDivider, "column" | "row">, by: number, width: number, height: number, gap: number): LabLayout {
  const next = structuredClone(layout);
  const perShare = (shares: number[], length: number) => (length - gap * (shares.length - 1)) / shares.reduce((sum, share) => sum + share, 0);
  if (row === null) {
    const [a, b] = [next[column], next[column + 1]];
    if (a && b) [a.width, b.width] = shift(a.width, b.width, by, perShare(next.map((entry) => entry.width), width), MIN_WIDTH);
  } else {
    const stack = next[column]?.panels ?? [];
    const [a, b] = [stack[row], stack[row + 1]];
    if (a && b) [a.height, b.height] = shift(a.height, b.height, by, perShare(stack.map((entry) => entry.height), height), MIN_HEIGHT);
  }
  return next;
}

/** Puts a panel beside another: left or right makes a column of its own, top or bottom shares that one's column. */
export function moveLabPanel(layout: LabLayout, id: LabPanel, target: LabPanel, side: LabSide): LabLayout {
  if (id === target) return layout;
  const next = structuredClone(layout).map((column) => ({ ...column, panels: column.panels.filter((panel) => panel.id !== id) })).filter(({ panels }) => panels.length);
  const at = next.findIndex(({ panels }) => panels.some((panel) => panel.id === target));
  const column = next[at]!;
  if (side === "left" || side === "right") {
    // The two share the space the target's column had.
    column.width /= 2;
    next.splice(side === "left" ? at : at + 1, 0, { width: column.width, panels: [{ id, height: 1 }] });
  } else {
    const row = column.panels.findIndex((panel) => panel.id === target);
    const beside = column.panels[row]!;
    beside.height /= 2;
    column.panels.splice(side === "top" ? row : row + 1, 0, { id, height: beside.height });
  }
  return next;
}

/** Where a panel dropped at a point would go: beside the panel under it, on the nearest side. */
export function labDropSpot(panels: Record<LabPanel, LabRect>, id: LabPanel, x: number, y: number): { target: LabPanel; side: LabSide } | null {
  const target = LAB_PANELS.find((other) => {
    const rect = panels[other];
    return other !== id && x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
  });
  if (!target) return null;
  const rect = panels[target];
  const across = (x - rect.x) / rect.width;
  const down = (y - rect.y) / rect.height;
  const sides: [LabSide, number][] = [["left", across], ["right", 1 - across], ["top", down], ["bottom", 1 - down]];
  return { target, side: sides.reduce((best, entry) => (entry[1] < best[1] ? entry : best))[0] };
}

/** One arrow key: up and down reorder a column; left and right step out into a column of its own, or into the next one. */
export function stepLabPanel(layout: LabLayout, id: LabPanel, step: "left" | "right" | "up" | "down"): LabLayout {
  const column = layout.findIndex(({ panels }) => panels.some((panel) => panel.id === id));
  const stack = layout[column]!.panels;
  const row = stack.findIndex((panel) => panel.id === id);
  if (step === "up" || step === "down") {
    const other = stack[row + (step === "up" ? -1 : 1)];
    return other ? moveLabPanel(layout, id, other.id, step === "up" ? "top" : "bottom") : layout;
  }
  if (stack.length > 1) return moveLabPanel(layout, id, stack[row ? 0 : 1]!.id, step);
  const beside = layout[column + (step === "left" ? -1 : 1)];
  return beside ? moveLabPanel(layout, id, beside.panels.at(-1)!.id, "bottom") : layout;
}
