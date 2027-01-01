import { describe, expect, it } from "vitest";
import type { PartyHostState } from "~/composables/usePartyHost";
import { FULL_BLUR, FULL_PIXELATE, NO_EFFECTS } from "./partyEffectOptions";
import { effectNames, nextEffectCommand, nextEffectsLabel, withKeptClear } from "./partyNextEffects";
import { sampleHostState } from "./testing/partyHostState";

const blurred = { ...NO_EFFECTS, blur: FULL_BLUR };
const withNext = (effects: PartyHostState["effects"] | null, overrides: Partial<PartyHostState> = {}) => {
  const [item] = sampleHostState().queue;
  return sampleHostState({ queue: [item!, { ...item!, effects }], ...overrides });
};

describe("withKeptClear", () => {
  it("gives a queue song's own effects the Clear over kept for every song", () => {
    const kept = { ...NO_EFFECTS, decay: true, decaySeconds: 45 };
    expect(withKeptClear(blurred, kept)).toEqual({ ...blurred, decay: true, decaySeconds: 45 });
    expect(withKeptClear(blurred, null)).toBe(blurred);
    expect(withKeptClear(null, kept)).toBeNull();
  });
});

describe("nextEffectCommand", () => {
  it("sets each effect on the next song and leaves the current one alone", () => {
    const expected = { B: { blur: FULL_BLUR }, X: { pixelate: FULL_PIXELATE }, O: { picture: "bubbles" }, V: { picture: "bubbles" }, L: { picture: "music" }, M: { muted: true } };
    for (const [key, change] of Object.entries(expected)) {
      expect(nextEffectCommand(withNext(null), key), key).toEqual({ type: "effects", target: "next", effects: { ...NO_EFFECTS, ...change } });
    }
    expect(nextEffectCommand(withNext(null), "R")).toBeNull();
  });

  it("replaces the effect already set but keeps mute, and a second press takes it off", () => {
    expect(nextEffectCommand(withNext(null, { nextEffects: blurred }), "M")).toMatchObject({ effects: { blur: FULL_BLUR, muted: true } });
    expect(nextEffectCommand(withNext(null, { nextEffects: { ...blurred, muted: true } }), "L")).toMatchObject({ effects: { blur: 0, picture: "music", muted: true } });
    expect(nextEffectCommand(withNext(null, { nextEffects: blurred }), "B")).toEqual({ type: "effects", target: "next", effects: null });
  });

  it("can clear one song while effects are kept for every song", () => {
    expect(nextEffectCommand(withNext(null, { keptEffects: blurred }), "B")).toEqual({ type: "effects", target: "next", effects: NO_EFFECTS, once: true });
  });

  it("changes the next song's own queue effects, since those win", () => {
    expect(nextEffectCommand(withNext(blurred), "X")).toEqual({ type: "queueEffects", index: 1, effects: { ...NO_EFFECTS, pixelate: FULL_PIXELATE } });
    expect(nextEffectCommand(withNext(blurred), "B")).toEqual({ type: "queueEffects", index: 1, effects: null });
  });
});

describe("an effect given by difficulty", () => {
  const auto = (overrides: Partial<PartyHostState> = {}) => {
    const state = withNext(blurred, overrides);
    state.queue[1]!.effectsFrom = "auto";
    return state;
  };

  it("is what a key press starts from, but gives way to the host's own", () => {
    expect(nextEffectCommand(auto(), "M")).toEqual({ type: "effects", target: "next", effects: { ...blurred, muted: true } });
    expect(nextEffectCommand(auto(), "B")).toEqual({ type: "effects", target: "next", effects: NO_EFFECTS });
    expect(nextEffectsLabel(auto())).toBe("Blur (auto)");
    expect(nextEffectsLabel(auto({ nextEffects: { ...NO_EFFECTS, muted: true } }))).toBe("Mute");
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

it("names the actual roll and reserves Shift+G for buzzers", () => {
  expect(effectNames({ ...blurred, random: true })).toBe("Random, Blur");
  expect(nextEffectCommand(withNext(null), "G")).toBeNull();
});
