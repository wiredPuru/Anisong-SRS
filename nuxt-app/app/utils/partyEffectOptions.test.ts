import { describe, expect, it } from "vitest";
import {
  BLUR_LEVELS, EFFECT_OPTIONS, NO_EFFECTS, addPreset, isPlain, levelIndex, optionsIn, parsePresets, removePreset, setPicture, setRandom, setStrength, stepEffect, toggleOption,
} from "./partyEffectOptions";

const option = (id: string) => EFFECT_OPTIONS.find((o) => o.id === id)!;

describe("effect options", () => {
  it("groups blur, pixelate and bubbles apart from music and mute", () => {
    expect(optionsIn("effects").map((o) => o.id)).toEqual(["blur", "pixelate", "bubbles"]);
    expect(optionsIn("playback").map((o) => o.id)).toEqual(["music", "muted"]);
  });

  it("toggles on and back to plain", () => {
    const on = toggleOption(NO_EFFECTS, option("blur"));
    expect(option("blur").on(on)).toBe(true);
    expect(isPlain(toggleOption(on, option("blur")))).toBe(true);
  });

  it("comes on at full, and shows a weaker strength as on", () => {
    expect(option("blur").set(NO_EFFECTS, true).blur).toBe(BLUR_LEVELS.at(-1));
    expect(option("blur").on({ ...NO_EFFECTS, blur: 8 })).toBe(true);
  });

  it("each effect replaces the one before, and leaves mute and Clear over alone", () => {
    const base = { ...NO_EFFECTS, muted: true, decay: true };
    const hiding = EFFECT_OPTIONS.filter((o) => o.id !== "muted");
    for (const before of hiding) {
      for (const after of hiding.filter((o) => o !== before)) {
        const out = toggleOption(before.set(base, true), after);
        expect(hiding.filter((o) => o.on(out)).map((o) => o.id), `${before.id} to ${after.id}`).toEqual([after.id]);
        expect(out).toMatchObject({ muted: true, decay: true });
        expect(toggleOption(out, after)).toEqual(base);
      }
    }
  });

  it("steps one effect, and turning one off leaves another alone", () => {
    const music = setPicture(NO_EFFECTS, "music");
    expect(stepEffect({ ...NO_EFFECTS, pixelate: 64 }, "pixelate", -1).pixelate).toBe(48);
    expect(stepEffect(music, "pixelate", 1)).toEqual({ ...NO_EFFECTS, pixelate: 8 });
    expect(setStrength(music, "blur", 0)).toEqual(music);
    expect(setPicture({ ...NO_EFFECTS, blur: 40 }, "video")).toEqual(NO_EFFECTS);
  });

  it("random flags the effects and clears the picks, leaving playback alone", () => {
    const out = setRandom({ ...NO_EFFECTS, blur: 40, muted: true }, true);
    expect(out.random).toBe(true);
    expect(optionsIn("effects").some((o) => o.on(out))).toBe(false);
    expect(out.muted).toBe(true);
    expect(isPlain(setRandom(out, false))).toBe(false);
    expect(setRandom(out, false).random).toBeUndefined();
  });

  it("picking an effect drops random", () => {
    const out = toggleOption(setRandom(NO_EFFECTS, true), option("blur"));
    expect(out.random).toBeUndefined();
    expect(option("blur").on(out)).toBe(true);
  });
});

describe("presets", () => {
  it("ignores malformed storage", () => {
    expect(parsePresets(null)).toEqual([]);
    expect(parsePresets("{")).toEqual([]);
    expect(parsePresets('[{"name":""},5]')).toEqual([]);
  });

  it("adds, replaces by name and removes", () => {
    const a = { name: "Blurry", effects: { ...NO_EFFECTS, blur: 40 } };
    let list = addPreset([], a);
    list = addPreset(list, { ...a, effects: setRandom(NO_EFFECTS, true) });
    expect(list).toHaveLength(1);
    expect(list[0]!.effects.random).toBe(true);
    expect(removePreset(list, "Blurry")).toEqual([]);
    expect(parsePresets(JSON.stringify(list))).toEqual(list);
  });
});

describe("strength levels", () => {
  it("finds the nearest step for any stored strength", () => {
    expect(levelIndex(BLUR_LEVELS, 0)).toBe(0);
    expect(levelIndex(BLUR_LEVELS, 40)).toBe(4);
    expect(levelIndex(BLUR_LEVELS, 100)).toBe(BLUR_LEVELS.length - 1);
  });
});
