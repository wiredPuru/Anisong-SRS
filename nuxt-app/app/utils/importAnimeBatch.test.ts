import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { importAnimeBatch, type ImportOneResult } from "./importAnimeBatch";

const ok = (added: number, alreadyAdded = 0): ImportOneResult => ({ title: "T", added, alreadyAdded, skipped: 0 });

describe("importAnimeBatch", () => {
  it("imports in order and totals the added cards", async () => {
    const importOne = vi.fn().mockResolvedValueOnce(ok(2)).mockResolvedValueOnce(ok(1));
    const result = await importAnimeBatch([5, 6], importOne);
    expect(importOne.mock.calls.map(([id]) => id)).toEqual([5, 6]);
    expect(result).toMatchObject({ done: 2, total: 2, added: 3, failed: 0, empty: 0, cancelled: false });
  });

  it("counts a failure and keeps going", async () => {
    const importOne = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(ok(1));
    expect(await importAnimeBatch([1, 2], importOne)).toMatchObject({ done: 2, added: 1, failed: 1 });
  });

  it("counts a show with nothing addable as empty", async () => {
    expect(await importAnimeBatch([1], vi.fn().mockResolvedValue(ok(0)))).toMatchObject({ added: 0, empty: 1 });
    expect(await importAnimeBatch([1], vi.fn().mockResolvedValue(ok(0, 2)))).toMatchObject({ empty: 0 });
  });

  it("stops between shows when asked and reports it", async () => {
    let calls = 0;
    const importOne = vi.fn().mockImplementation(async () => { calls += 1; return ok(1); });
    const result = await importAnimeBatch([1, 2, 3], importOne, { shouldStop: () => calls >= 1 });
    expect(result).toMatchObject({ done: 1, total: 3, cancelled: true });
    expect(importOne).toHaveBeenCalledTimes(1);
  });

  it("handles an empty list", async () => {
    expect(await importAnimeBatch([], vi.fn())).toMatchObject({ done: 0, total: 0, cancelled: false });
  });

  it("totals the cards that joined a deck", async () => {
    const importOne = vi.fn()
      .mockResolvedValueOnce({ ...ok(2), addedToDeck: 2 })
      .mockResolvedValueOnce({ ...ok(0, 1), addedToDeck: 1 })
      .mockResolvedValueOnce(ok(1));
    expect(await importAnimeBatch([1, 2, 3], importOne)).toMatchObject({ added: 3, addedToDeck: 3 });
  });

  it("looks the coming shows up in groups, and carries on when that fails", async () => {
    const ids = Array.from({ length: 51 }, (_, i) => i + 1);
    const prepare = vi.fn().mockRejectedValue(new Error("down"));
    expect(await importAnimeBatch(ids, vi.fn().mockResolvedValue(ok(1)), { prepare })).toMatchObject({ done: 51, failed: 0 });
    expect(prepare.mock.calls.map(([group]) => group)).toEqual([ids.slice(0, 50), [51]]);
  });

  it("reports each show as it finishes and totals what was left out", async () => {
    const onShow = vi.fn();
    const importOne = vi.fn().mockResolvedValueOnce({ ...ok(1), leftOut: 3 }).mockRejectedValueOnce(new Error("down"));
    expect(await importAnimeBatch([7, 8], importOne, { onShow })).toMatchObject({ leftOut: 3, failed: 1 });
    expect(onShow.mock.calls.map(([id, result]) => [id, result?.added ?? null])).toEqual([[7, 1], [8, null]]);
  });

  describe("when a song site is busy", () => {
    const busy = Object.assign(new Error("busy"), { statusCode: 503 });
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it("waits and tries the same show again", async () => {
      const onWait = vi.fn();
      const importOne = vi.fn().mockRejectedValueOnce(busy).mockResolvedValue(ok(1));
      const run = importAnimeBatch([1, 2], importOne, { retryWaits: [1000, 1000], onWait });
      await vi.advanceTimersByTimeAsync(900);
      expect(importOne).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(100);
      expect(await run).toMatchObject({ done: 2, added: 2, failed: 0 });
      expect(importOne.mock.calls).toEqual([[1, false], [1, false], [2, false]]);
      expect(onWait.mock.calls).toEqual([[true], [false]]);
    });

    it("stops waiting for the rest of the run once every wait is used up", async () => {
      const importOne = vi.fn().mockImplementation(async (_id, lastTry) => { if (!lastTry) throw busy; return ok(1); });
      const run = importAnimeBatch([1, 2], importOne, { retryWaits: [1000] });
      await vi.advanceTimersByTimeAsync(1000);
      expect(await run).toMatchObject({ done: 2, added: 2 });
      expect(importOne.mock.calls).toEqual([[1, false], [1, true], [2, true]]);
    });

    it("can be stopped while it waits, leaving that show for later", async () => {
      let stop = false;
      const onShow = vi.fn();
      const run = importAnimeBatch([1], vi.fn().mockRejectedValue(busy), { retryWaits: [60_000], shouldStop: () => stop, onShow });
      await vi.advanceTimersByTimeAsync(1000);
      stop = true;
      await vi.advanceTimersByTimeAsync(250);
      expect(await run).toMatchObject({ done: 0, failed: 0, cancelled: true });
      expect(onShow).not.toHaveBeenCalled();
    });

    it("does not wait for any other failure", async () => {
      expect(await importAnimeBatch([1], vi.fn().mockRejectedValue(new Error("no")), { retryWaits: [1000] })).toMatchObject({ failed: 1 });
    });
  });
});
