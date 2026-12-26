import { describe, expect, it } from "vitest";
import type { PartySongCensor } from "~/composables/usePartyHost";
import { censorAreaCells, censorBoxesAt, clipTimeLabel, queueCensorStatus, tokenLabel } from "./partyCensorStatus";

const entry = (over: Partial<PartySongCensor>): PartySongCensor => ({ status: "ready", key: "k", boxes: [], error: null, ...over });
const box = { start: 1, end: 2, x: 0, y: 0, w: 1, h: 1, kind: "anime" as const };

describe("queueCensorStatus", () => {
  it("tells unscanned, clean and blurred songs apart", () => {
    expect(queueCensorStatus({ censor: null }).key).toBe("none");
    expect(queueCensorStatus({ censor: entry({}) }).label).toBe("Ready: nothing to blur");
    expect(queueCensorStatus({ censor: entry({ boxes: [box] }) }).label).toBe("Ready: 1 area blurred");
    expect(queueCensorStatus({ censor: entry({ boxes: [box, box] }) }).label).toBe("Ready: 2 areas blurred");
  });

  it("says why a scan failed", () => {
    expect(queueCensorStatus({ censor: entry({ status: "failed", error: "no ffmpeg" }) }).label).toContain("no ffmpeg");
  });
});

describe("censorBoxesAt", () => {
  it("includes a box from its start up to, not including, its end", () => {
    const later = { ...box, start: 2, end: 3 };
    expect(censorBoxesAt([box, later], 0.9)).toEqual([]);
    expect(censorBoxesAt([box, later], 1)).toEqual([box]);
    expect(censorBoxesAt([box, later], 2)).toEqual([later]);
  });
});

describe("censorAreaCells", () => {
  it("uses fewer pixels as the blur grows, and always at least one", () => {
    const area = { w: 0.5, h: 0.25 };
    expect(censorAreaCells(area, 16 / 9, 100)).toEqual({ cols: 7, rows: 2 });
    expect(censorAreaCells(area, 16 / 9, 50)).toEqual({ cols: 14, rows: 4 });
    expect(censorAreaCells({ w: 0.01, h: 0.01 }, 16 / 9, 100)).toEqual({ cols: 1, rows: 1 });
  });
});

describe("labels", () => {
  it("formats clip times and token counts", () => {
    expect(clipTimeLabel(5.5)).toBe("0:05.5");
    expect(clipTimeLabel(72)).toBe("1:12");
    expect(tokenLabel(999)).toBe("999");
    expect(tokenLabel(12345)).toBe("12.3k");
  });
});
