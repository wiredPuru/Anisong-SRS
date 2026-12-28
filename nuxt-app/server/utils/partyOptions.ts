/** How well known a show is, by AniList popularity: top 100, top 500, top 1000, the rest. */
export const AUTO_LEVELS = ["veryEasy", "easy", "medium", "hard"] as const;
export type AutoLevel = (typeof AUTO_LEVELS)[number];
export const AUTO_EFFECTS = ["none", "random", "blur", "pixelate", "bubbles", "mute"] as const;
export type AutoEffect = (typeof AUTO_EFFECTS)[number];

/** Each is a percentage of the standard look; pulse 0 keeps the circles one size. */
export interface PartyBubbles {
  speed: number;
  size: number;
  count: number;
  pulse: number;
}

export interface PartyOptions {
  /** Gives the song and the artist a color each, so they are easy to tell apart. */
  songArtistColors: boolean;
  bubbles: PartyBubbles;
  /** A wrong buzz sits the player out until the next song, or for some seconds. */
  buzzLock: { mode: "song" | "time"; seconds: number };
  /** Marks songs still to come with an effect by how well known the show is. */
  autoEffects: { enabled: boolean; levels: Record<AutoLevel, AutoEffect> };
}

export const BUBBLE_RANGES: Record<keyof PartyBubbles, { min: number; max: number }> = {
  speed: { min: 25, max: 400 },
  size: { min: 50, max: 400 },
  count: { min: 25, max: 200 },
  pulse: { min: 0, max: 100 },
};
export const BUZZ_LOCK_MAX_S = 120;

export const DEFAULT_PARTY_OPTIONS: PartyOptions = {
  songArtistColors: false,
  bubbles: { speed: 100, size: 100, count: 100, pulse: 0 },
  buzzLock: { mode: "song", seconds: 5 },
  autoEffects: { enabled: false, levels: { veryEasy: "mute", easy: "random", medium: "none", hard: "none" } },
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const within = (value: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, value)));

/** Numbers are clamped into range; anything of the wrong type is an error. */
export function parsePartyOptions(raw: unknown): PartyOptions | { error: string } {
  if (!isRecord(raw)) return { error: "options must be an object" };
  const { songArtistColors, bubbles, buzzLock, autoEffects } = raw;
  if (typeof songArtistColors !== "boolean") return { error: "songArtistColors must be a boolean" };
  if (!isRecord(bubbles)) return { error: "bubbles must be an object" };
  const parsedBubbles = { ...DEFAULT_PARTY_OPTIONS.bubbles };
  for (const key of Object.keys(BUBBLE_RANGES) as (keyof PartyBubbles)[]) {
    const value = bubbles[key];
    if (!isNumber(value)) return { error: `bubbles.${key} must be a number` };
    parsedBubbles[key] = within(value, BUBBLE_RANGES[key].min, BUBBLE_RANGES[key].max);
  }
  if (!isRecord(buzzLock) || (buzzLock.mode !== "song" && buzzLock.mode !== "time")) return { error: "buzzLock.mode must be 'song' or 'time'" };
  if (!isNumber(buzzLock.seconds)) return { error: "buzzLock.seconds must be a number" };
  if (!isRecord(autoEffects) || typeof autoEffects.enabled !== "boolean" || !isRecord(autoEffects.levels)) return { error: "autoEffects needs enabled and levels" };
  const levels = { ...DEFAULT_PARTY_OPTIONS.autoEffects.levels };
  for (const level of AUTO_LEVELS) {
    const effect = autoEffects.levels[level];
    if (!AUTO_EFFECTS.includes(effect as AutoEffect)) return { error: `autoEffects.levels.${level} must be one of ${AUTO_EFFECTS.join(", ")}` };
    levels[level] = effect as AutoEffect;
  }
  return {
    songArtistColors,
    bubbles: parsedBubbles,
    buzzLock: { mode: buzzLock.mode, seconds: within(buzzLock.seconds, 1, BUZZ_LOCK_MAX_S) },
    autoEffects: { enabled: autoEffects.enabled, levels },
  };
}

/** Saved options read back over the defaults, so a setting added since is not lost with the rest. */
export function upgradeSavedOptions(saved: unknown): unknown {
  if (!isRecord(saved)) return saved;
  const nested = (key: "bubbles" | "buzzLock") => ({ ...DEFAULT_PARTY_OPTIONS[key], ...(isRecord(saved[key]) ? saved[key] : {}) });
  const auto = isRecord(saved.autoEffects) ? saved.autoEffects : {};
  return {
    ...DEFAULT_PARTY_OPTIONS,
    ...saved,
    bubbles: nested("bubbles"),
    buzzLock: nested("buzzLock"),
    autoEffects: { ...DEFAULT_PARTY_OPTIONS.autoEffects, ...auto, levels: { ...DEFAULT_PARTY_OPTIONS.autoEffects.levels, ...(isRecord(auto.levels) ? auto.levels : {}) } },
  };
}
