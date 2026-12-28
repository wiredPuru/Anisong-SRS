import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchStream } from "./streamWatchdog";

describe("watchStream", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("stays quiet while pings arrive, then reports a silent stream once", () => {
    const source = new EventTarget();
    const onQuiet = vi.fn();
    watchStream(source, onQuiet, 1000);
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(900);
      source.dispatchEvent(new Event("ping"));
    }
    expect(onQuiet).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5000);
    expect(onQuiet).toHaveBeenCalledTimes(1);
  });

  it("does nothing once stopped", () => {
    const source = new EventTarget();
    const onQuiet = vi.fn();
    const stop = watchStream(source, onQuiet, 1000);
    stop();
    source.dispatchEvent(new Event("message"));
    vi.advanceTimersByTime(5000);
    expect(onQuiet).not.toHaveBeenCalled();
  });
});
