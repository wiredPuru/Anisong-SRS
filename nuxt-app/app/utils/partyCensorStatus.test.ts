import { describe, expect, it } from "vitest";
import type { PartySongCensor } from "~/composables/usePartyHost";
import { censorAreaCells, clipTimeLabel, queueCensorStatus, scanDateLabel, tokenLabel } from "./partyCensorStatus";

const entry = (over: Partial<PartySongCensor>): PartySongCensor => ({ status: "ready", key: "k", boxes: [], scannedAt: null, error: null, ...over });
const box = { start: 1, end: 2, x: 0, y: 0, w: 1, h: 1, kind: "anime" as const };

describe("queueCensorStatus", () => {
  it("tells unscanned, clean and blurred songs apart", () => {
    expect(queueCensorStatus({ censor: null }).key).toBe("none");
    expect(queueCensorStatus({ censor: entry({}) }).label).toBe("Ready: nothing to blur");
    expect(queueCensorStatus({ censor: entry({ boxes: [box] }) }).label).toBe("Ready: 1 blur");
    expect(queueCensorStatus({ censor: entry({ boxes: [box, box] }) }).label).toBe("Ready: 2 blurs");
  });

  it("says why a scan failed", () => {
    expect(queueCensorStatus({ censor: entry({ status: "failed", error: "no ffmpeg" }) }).label).toBe("Scan failed: no ffmpeg");
    expect(queueCensorStatus({ censor: entry({ status: "failed", error: "limit", boxes: [box] }) }).label).toContain("blur stays on");
  });
});

describe("censorAreaCells", () => {
  it("uses fewer pixels as the blur grows, and always at least one", () => {
    const area = { w: 0.5, h: 0.25 };
    expect(censorAreaCells(area, 16 / 9, 100)).toEqual({ cols: 7, rows: 2 });
    expect(censorAreaCells(area, 16 / 9, 50)).toEqual({ cols: 14, rows: 4 });
    expect(censorAreaCells({ w: 0.01, h: 0.01 }, 16 / 9, 100)).toEqual({ cols: 1, rows: 1 });
  });

  it("blurs a whole picture twice as hard", () => {
    expect(censorAreaCells({ w: 1, h: 1 }, 16 / 9, 50)).toEqual({ cols: 14, rows: 8 });
  });
});

describe("labels", () => {
  it("dates a saved scan", () => {
    const scannedAt = new Date(2026, 11, 25, 9).getTime();
    expect(scanDateLabel(scannedAt, new Date(2026, 11, 25, 20))).toBe("today");
    expect(scanDateLabel(scannedAt, new Date(2026, 11, 26, 1))).toBe("Dec 25, 2026");
    expect(queueCensorStatus({ censor: entry({ scannedAt: new Date(2020, 0, 5).getTime() }) }).label).toBe("Ready: nothing to blur (scanned Jan 5, 2020)");
  });

  it("formats clip times and token counts", () => {
    expect(clipTimeLabel(5.5)).toBe("0:05.5");
    expect(clipTimeLabel(72)).toBe("1:12");
    expect(tokenLabel(999)).toBe("999");
    expect(tokenLabel(12345)).toBe("12.3k");
  });
});
