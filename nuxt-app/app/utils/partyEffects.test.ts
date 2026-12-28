import { describe, expect, it } from "vitest";
import { blurStyle, effectStrength, swollenRadius, visibleBlock } from "./partyEffects";

describe("swollenRadius", () => {
  it("only ever grows, from its usual size to covering the screen", () => {
    const sizes = Array.from({ length: 21 }, (_, i) => swollenRadius(40, 3000, i / 20));
    expect(sizes[0]).toBe(40);
    expect(sizes.at(-1)).toBe(3000);
    expect(sizes.every((size, i) => i === 0 || size > sizes[i - 1]!)).toBe(true);
    expect(swollenRadius(40, 3000, 2)).toBe(3000);
  });
});

describe("effectStrength", () => {
  it("holds steady without decay", () => {
    expect(effectStrength(20, false, 10, 999)).toBe(20);
  });

  it("falls linearly to 0 over the decay time and stays there", () => {
    expect(effectStrength(20, true, 10, 0)).toBe(20);
    expect(effectStrength(20, true, 10, 5)).toBe(10);
    expect(effectStrength(20, true, 10, 10)).toBe(0);
    expect(effectStrength(20, true, 10, 30)).toBe(0);
  });

  it("treats time before the start as the start", () => {
    expect(effectStrength(20, true, 10, -4)).toBe(20);
  });

  it("is 0 when the effect is off", () => {
    expect(effectStrength(0, true, 10, 0)).toBe(0);
  });
});

describe("visibleBlock", () => {
  it("rounds the block size and switches off below 2px", () => {
    expect(visibleBlock(15.6)).toBe(16);
    expect(visibleBlock(1.3)).toBe(0);
    expect(visibleBlock(0)).toBe(0);
  });
});

describe("screen scaling", () => {
  it("scales blur with the screen height", () => {
    expect(blurStyle(0)).toBeNull();
    expect(blurStyle(108)?.filter).toBe("blur(10.00cqh)");
  });
});
