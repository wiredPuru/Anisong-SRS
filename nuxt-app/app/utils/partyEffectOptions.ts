import type { PartyEffects, PartyPicture } from "~/composables/usePartyDisplay";

export type EffectGroup = "effects" | "playback";

export interface EffectOption {
  id: string;
  label: string;
  group: EffectGroup;
  on: (effects: PartyEffects) => boolean;
  set: (effects: PartyEffects, on: boolean) => PartyEffects;
}

export const NO_EFFECTS: PartyEffects = { blur: 0, pixelate: 0, decay: false, decaySeconds: 20, muted: false, picture: "video" };
// Full strength, matching BLUR_MAX and PIXELATE_MAX in server/utils/partyGame.ts.
// An effect always comes on at full, and the host steps it down from there.
export const FULL_BLUR = 100;
export const FULL_PIXELATE = 96;
/** The strengths the - and + buttons step through; the first is off. */
export const BLUR_LEVELS: readonly number[] = [0, 8, 16, 28, 44, 64, FULL_BLUR];
export const PIXELATE_LEVELS: readonly number[] = [0, 8, 16, 24, 32, 48, 64, 77, FULL_PIXELATE];

export function levelIndex(levels: readonly number[], value: number): number {
  return levels.reduce((best, level, i) => (Math.abs(level - value) < Math.abs(levels[best]! - value) ? i : best), 0);
}

export type SteppedEffect = "blur" | "pixelate";

/** One effect hides the picture at a time, so picking one starts from none of them. */
const UNHIDDEN = { blur: 0, pixelate: 0, picture: "video" } as const;

/** Blurs or pixelates the picture in place of whatever was hiding it; 0 only turns that one off. */
export function setStrength(effects: PartyEffects, key: SteppedEffect, value: number): PartyEffects {
  return { ...effects, ...(value > 0 ? UNHIDDEN : {}), [key]: value };
}

/** Bubbles or the music player in place of whatever was hiding the picture; "video" shows it clearly. */
export function setPicture(effects: PartyEffects, picture: PartyPicture): PartyEffects {
  return { ...effects, ...UNHIDDEN, picture };
}

/** Moves an effect one level up or down its own scale, stopping at full and at off. */
export function stepEffect(effects: PartyEffects, key: SteppedEffect, direction: 1 | -1): PartyEffects {
  const levels = key === "blur" ? BLUR_LEVELS : PIXELATE_LEVELS;
  return setStrength(effects, key, levels[Math.min(levels.length - 1, Math.max(0, levelIndex(levels, effects[key]) + direction))]!);
}

// Add or drop an option here and every chip row follows.
export const EFFECT_OPTIONS: readonly EffectOption[] = [
  { id: "blur", label: "Blur", group: "effects", on: (e) => e.blur > 0, set: (e, on) => setStrength(e, "blur", on ? FULL_BLUR : 0) },
  { id: "pixelate", label: "Pixelate", group: "effects", on: (e) => e.pixelate > 0, set: (e, on) => setStrength(e, "pixelate", on ? FULL_PIXELATE : 0) },
  { id: "bubbles", label: "Bubbles", group: "effects", on: (e) => e.picture === "bubbles", set: (e, on) => setPicture(e, on ? "bubbles" : "video") },
  { id: "music", label: "Music player", group: "playback", on: (e) => e.picture === "music", set: (e, on) => setPicture(e, on ? "music" : "video") },
  { id: "muted", label: "Mute", group: "playback", on: (e) => e.muted, set: (e, on) => ({ ...e, muted: on }) },
];

export const EFFECT_GROUPS: readonly { id: EffectGroup; label: string }[] = [
  { id: "effects", label: "Effects" },
  { id: "playback", label: "Playback" },
];

export function optionsIn(group: EffectGroup): EffectOption[] {
  return EFFECT_OPTIONS.filter((option) => option.group === group);
}

export function isPlain(effects: PartyEffects): boolean {
  return JSON.stringify(effects) === JSON.stringify(NO_EFFECTS);
}

export function toggleOption(base: PartyEffects, option: EffectOption): PartyEffects {
  const { random: _flag, ...rest } = base;
  return option.set(rest, !option.on(rest));
}

// Random is a flag the server resolves into blur, pixelate or bubbles as each
// song starts, so every song gets its own pick. Setting it clears the picks.
export function setRandom(base: PartyEffects, on: boolean): PartyEffects {
  const cleared = setPicture(base, "video");
  if (!on) {
    const { random: _flag, ...rest } = cleared;
    return rest;
  }
  return { ...cleared, random: true };
}

export interface EffectPreset {
  name: string;
  effects: PartyEffects;
}

export const PRESET_STORAGE_KEY = "gaqSrs:partyEffectPresets";
export const MAX_PRESETS = 12;

export function parsePresets(raw: string | null): EffectPreset[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.flatMap((entry): EffectPreset[] => {
      if (typeof entry !== "object" || entry === null) return [];
      const { name, effects } = entry as Record<string, unknown>;
      if (typeof name !== "string" || !name.trim() || typeof effects !== "object" || effects === null) return [];
      return [{ name: name.trim().slice(0, 24), effects: { ...NO_EFFECTS, ...(effects as Partial<PartyEffects>) } }];
    }).slice(0, MAX_PRESETS);
  } catch {
    return [];
  }
}

export function addPreset(presets: EffectPreset[], preset: EffectPreset): EffectPreset[] {
  const name = preset.name.trim().slice(0, 24);
  if (!name) return presets;
  const rest = presets.filter((existing) => existing.name !== name);
  return [...rest, { ...preset, name }].slice(-MAX_PRESETS);
}

export function removePreset(presets: EffectPreset[], name: string): EffectPreset[] {
  return presets.filter((preset) => preset.name !== name);
}
