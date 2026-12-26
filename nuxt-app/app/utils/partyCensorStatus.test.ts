import { describe, expect, it } from "vitest";
import type { PartySongCensor } from "~/composables/usePartyHost";
import { clipTimeLabel, queueCensorStatus, tokenLabel } from "./partyCensorStatus";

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

describe("labels", () => {
  it("formats clip times and token counts", () => {
    expect(clipTimeLabel(5.5)).toBe("0:05.5");
    expect(clipTimeLabel(72)).toBe("1:12");
    expect(tokenLabel(999)).toBe("999");
    expect(tokenLabel(12345)).toBe("12.3k");
  });
});
