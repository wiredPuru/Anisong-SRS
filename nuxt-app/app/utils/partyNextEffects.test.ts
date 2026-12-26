import { describe, expect, it } from "vitest";
import type { PartyHostState } from "~/composables/usePartyHost";
import { FULL_BLUR, FULL_PIXELATE, NO_EFFECTS } from "./partyEffectOptions";
import { nextEffectCommand, nextEffectsLabel } from "./partyNextEffects";
import { sampleHostState } from "./testing/partyHostState";

const blurred = { ...NO_EFFECTS, blur: FULL_BLUR };
const withNext = (effects: PartyHostState["effects"] | null, overrides: Partial<PartyHostState> = {}) => {
  const [item] = sampleHostState().queue;
  return sampleHostState({ queue: [item!, { ...item!, effects }], ...overrides });
};

describe("nextEffectCommand", () => {
  it("sets each effect on the next song and leaves the current one alone", () => {
    const expected = { B: { blur: FULL_BLUR }, X: { pixelate: FULL_PIXELATE }, V: { picture: "bubbles" }, L: { picture: "music" }, M: { muted: true } };
    for (const [key, change] of Object.entries(expected)) {
      expect(nextEffectCommand(withNext(null), key), key).toEqual({ type: "effects", target: "next", effects: { ...NO_EFFECTS, ...change } });
    }
    expect(nextEffectCommand(withNext(null), "R")).toBeNull();
  });

  it("adds to what is already set, and a second press takes it off", () => {
    expect(nextEffectCommand(withNext(null, { nextEffects: blurred }), "M")).toMatchObject({ effects: { blur: FULL_BLUR, muted: true } });
    expect(nextEffectCommand(withNext(null, { nextEffects: blurred }), "B")).toEqual({ type: "effects", target: "next", effects: null });
  });

  it("can clear one song while effects are kept for every song", () => {
    expect(nextEffectCommand(withNext(null, { keptEffects: blurred }), "B")).toEqual({ type: "effects", target: "next", effects: NO_EFFECTS });
  });

  it("changes the next song's own queue effects, since those win", () => {
    expect(nextEffectCommand(withNext(blurred), "X")).toEqual({ type: "queueEffects", index: 1, effects: { ...blurred, pixelate: FULL_PIXELATE } });
    expect(nextEffectCommand(withNext(blurred), "B")).toEqual({ type: "queueEffects", index: 1, effects: null });
  });
});

describe("nextEffectsLabel", () => {
  it("names what the next song alone will start with", () => {
    expect(nextEffectsLabel(withNext(null))).toBeNull();
    expect(nextEffectsLabel(withNext(null, { nextEffects: { ...blurred, muted: true } }))).toBe("Blur, Mute");
    expect(nextEffectsLabel(withNext({ ...NO_EFFECTS, random: true }))).toBe("Random");
    expect(nextEffectsLabel(withNext(null, { nextEffects: NO_EFFECTS }))).toBe("No effects");
  });
});
