import { describe, expect, it } from "vitest";
import { changeEffects, changeKept, oneEffect, rollBubbles, unrolled } from "./partyEffectRules.ts";
import type { PartyEffects } from "./partyGame.ts";
import { BUBBLE_RANGES } from "./partyOptions.ts";

const plain: PartyEffects = { blur: 0, pixelate: 0, decay: false, decaySeconds: 20, muted: false, picture: "video" };
const clearing: PartyEffects = { ...plain, decay: true };

describe("rollBubbles", () => {
  it("stays in range and never shows nearly nothing or nearly everything", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const looks = Array.from({ length: 2000 }, () => rollBubbles(random));
    for (const look of looks) {
      for (const [key, { min, max }] of Object.entries(BUBBLE_RANGES)) {
        const value = look[key as keyof typeof look];
        expect(value).toBeGreaterThanOrEqual(min);
        expect(value).toBeLessThanOrEqual(max);
        expect(value % 5).toBe(0);
      }
      const shown = (look.count / 100) * (look.size / 100) ** 2;
      expect(shown).toBeGreaterThan(0.5);
      expect(shown).toBeLessThan(4.5);
    }
    expect(new Set(looks.map((look) => JSON.stringify(look))).size).toBeGreaterThan(1000);
    expect(looks.some((look) => look.pulse === 0) && looks.some((look) => look.pulse > 50)).toBe(true);
  });

  it("mostly gives fast circles a small size and slow ones a big one, but not always", () => {
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const looks = Array.from({ length: 4000 }, () => rollBubbles(random));
    const shareBig = (some: typeof looks) => some.filter((look) => look.size > 180).length / some.length;
    const fast = shareBig(looks.filter((look) => look.speed >= 240));
    const slow = shareBig(looks.filter((look) => look.speed <= 100));
    expect(fast).toBeGreaterThan(0.05);
    expect(fast).toBeLessThan(0.3);
    expect(slow).toBeGreaterThan(0.7);
    expect(slow).toBeLessThan(0.95);
  });
});

describe("changeEffects", () => {
  it("counts again from an effect just turned on", () => {
    for (const patch of [{ blur: 100 }, { pixelate: 77 }, { picture: "bubbles" }, { picture: "music" }, { muted: true }] as Partial<PartyEffects>[]) {
      expect(changeEffects(clearing, 0, { ...clearing, ...patch }, 40)).toEqual({ effects: { ...clearing, ...patch }, clearFrom: 40 });
    }
  });

  it("counts from when Clear over is ticked", () => {
    const blurred = { ...plain, blur: 100 };
    expect(changeEffects(blurred, 0, { ...blurred, decay: true }, 40)).toEqual({ effects: { ...blurred, decay: true }, clearFrom: 40 });
  });

  it("does not bring back what had already faded", () => {
    const from = { ...clearing, blur: 100, picture: "music" as const, muted: true };
    expect(changeEffects(from, 0, { ...from, pixelate: 77 }, 10)).toEqual({ effects: { ...from, blur: 50, pixelate: 77 }, clearFrom: 10 });
    expect(changeEffects(from, 0, { ...from, pixelate: 77 }, 30).effects).toEqual({ ...clearing, pixelate: 77 });
  });

  it("starts over from full when only the time to clear changes", () => {
    const from = { ...clearing, blur: 100, picture: "bubbles" as const };
    expect(changeEffects(from, 0, { ...from, decaySeconds: 45 }, 15)).toEqual({ effects: { ...from, decaySeconds: 45 }, clearFrom: 15 });
  });

  it("leaves the count alone when an effect is turned off or nothing clears", () => {
    const from = { ...clearing, blur: 100 };
    expect(changeEffects(from, 3, clearing, 10)).toEqual({ effects: clearing, clearFrom: 3 });
    expect(changeEffects(plain, 0, { ...plain, blur: 100 }, 10)).toEqual({ effects: { ...plain, blur: 100 }, clearFrom: 0 });
  });
});

describe("oneEffect", () => {
  it("keeps only the effect that covered the rest", () => {
    const all = { ...plain, blur: 100, pixelate: 77, muted: true };
    expect(oneEffect({ ...all, picture: "music" })).toEqual({ ...plain, picture: "music", muted: true });
    expect(oneEffect(all)).toEqual({ ...plain, pixelate: 77, muted: true });
    expect(oneEffect({ ...plain, blur: 100 })).toEqual({ ...plain, blur: 100 });
  });
});

describe("changeKept", () => {
  it("replaces the kept effect even when this song had another", () => {
    const from = { ...plain, picture: "music" as const };
    expect(changeKept({ ...clearing, blur: 100 }, from, { ...plain, pixelate: 77 })).toEqual({ ...clearing, pixelate: 77 });
  });

  it("takes on only what the host changed", () => {
    const from = { ...clearing, blur: 50 };
    expect(changeKept({ ...clearing, blur: 100 }, from, { ...from, muted: true })).toEqual({ ...clearing, blur: 100, muted: true });
  });

  it("keeps random without this song's pick, and drops it when turned off", () => {
    const random = { ...plain, random: true };
    const rolled = { ...random, blur: 100 };
    expect(changeKept(random, rolled, { ...rolled, muted: true })).toEqual({ ...random, muted: true });
    expect(changeKept(random, rolled, plain)).toEqual(plain);
    expect(unrolled(rolled)).toEqual(random);
  });
});
