import { parsePresetSettings, type EndlessPresetSettings } from "./partyEndlessPresets.ts";

/** What the host decides before a looting round. */
export interface LootSetup {
  /** Shows scattered in the box, one song each. */
  titles: number;
  /** Places offering five of those songs at once. */
  towers: number;
  /** Songs each player can hold. */
  carry: number;
  seconds: number;
  /** Extra points for scoring on a song you collected. */
  bonus: number;
  /** The most collected songs the quiz plays, shared evenly between players; 0 plays them all. */
  quiz: number;
  /** Where the songs come from: the same choices as an endless playlist. */
  songs: EndlessPresetSettings;
}

export const DEFAULT_LOOT_SETUP: LootSetup = {
  titles: 60,
  towers: 3,
  carry: 5,
  seconds: 90,
  bonus: 1,
  quiz: 0,
  songs: { difficulties: null, downloadedOnly: false, outsideLibrary: false, popularity: "any", deckId: null, filters: null },
};

const LIMITS = { titles: [5, 200], towers: [0, 40], carry: [1, 30], seconds: [15, 600], bonus: [0, 100], quiz: [0, 200] } as const;

/** A quiz size from the host, kept in range; null for anything that is not a number. */
export function parseQuizSize(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const [low, high] = LIMITS.quiz;
  return Math.round(Math.min(high, Math.max(low, value)));
}

/** Numbers are clamped into range; anything of the wrong kind is an error. */
export function parseLootSetup(raw: unknown): LootSetup | { error: string } {
  if (typeof raw !== "object" || raw === null) return { error: "setup must be an object" };
  const given = raw as Record<string, unknown>;
  const numbers = { titles: 0, towers: 0, carry: 0, seconds: 0, bonus: 0, quiz: 0 };
  for (const key of Object.keys(numbers) as (keyof typeof numbers)[]) {
    // A setup saved before these existed has none.
    const value = key === "towers" || key === "quiz" ? (given[key] ?? DEFAULT_LOOT_SETUP[key]) : given[key];
    if (typeof value !== "number" || !Number.isFinite(value)) return { error: `${key} must be a number` };
    const [low, high] = LIMITS[key];
    numbers[key] = Math.round(Math.min(high, Math.max(low, value)));
  }
  const songs = parsePresetSettings(given.songs);
  return "error" in songs ? { error: songs.error } : { ...numbers, songs: songs.settings };
}
