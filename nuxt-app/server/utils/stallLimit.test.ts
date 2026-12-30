import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { stallLimit } from "./stallLimit.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("lets a long transfer run while pieces arrive, and stops one that goes quiet", () => {
  const limit = stallLimit(30_000);
  for (let i = 0; i < 5; i++) {
    vi.advanceTimersByTime(20_000);
    limit.alive();
  }
  expect(limit.signal.aborted).toBe(false);
  vi.advanceTimersByTime(30_000);
  expect(limit.signal.reason).toMatchObject({ name: "TimeoutError" });
});

it("never fires once done", () => {
  const limit = stallLimit(1000);
  limit.done();
  vi.advanceTimersByTime(5000);
  expect(limit.signal.aborted).toBe(false);
});
