import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createShotDesk, isPng } from "./partyShot.ts";

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);

describe("shot desk", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("hands the picture to the one who asked, once", async () => {
    const desk = createShotDesk(1000);
    const shot = desk.wait(3);
    expect(desk.deliver(2, png)).toBe(false);
    expect(desk.deliver(3, png)).toBe(true);
    expect(desk.deliver(3, png)).toBe(false);
    await expect(shot).resolves.toBe(png);
  });

  it("fails when no display answers", async () => {
    const shot = expect(createShotDesk(1000).wait(1)).rejects.toMatchObject({ statusCode: 504 });
    vi.advanceTimersByTime(1000);
    await shot;
  });

  it("fails when the display could not take one, or sent something else", async () => {
    const desk = createShotDesk(1000);
    for (const bad of [null, new Uint8Array([1, 2, 3])]) {
      const shot = expect(desk.wait(1)).rejects.toMatchObject({ statusCode: 502 });
      desk.deliver(1, bad);
      await shot;
    }
    expect(isPng(new Uint8Array())).toBe(false);
  });
});
