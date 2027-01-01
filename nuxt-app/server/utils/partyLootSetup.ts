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
  /** The collected songs start with the music player in place of their video. */
  musicOnly: boolean;
  /** Where the songs come from: the same choices as an endless playlist. */
  songs: EndlessPresetSettings;
}

export const DEFAULT_LOOT_SETUP: LootSetup = {
  titles: 60,
  towers: 3,
  carry: 5,
  seconds: 90,
  bonus: 1,
  musicOnly: false,
  songs: { difficulties: null, downloadedOnly: false, outsideLibrary: false, popularity: "any", deckId: null, filters: null },
};

const LIMITS = { titles: [5, 200], towers: [0, 40], carry: [1, 30], seconds: [15, 600], bonus: [0, 100] } as const;

/** Numbers are clamped into range; anything of the wrong kind is an error. */
export function parseLootSetup(raw: unknown): LootSetup | { error: string } {
  if (typeof raw !== "object" || raw === null) return { error: "setup must be an object" };
  const given = raw as Record<string, unknown>;
  const numbers = { titles: 0, towers: 0, carry: 0, seconds: 0, bonus: 0 };
  for (const key of Object.keys(numbers) as (keyof typeof numbers)[]) {
    // A setup saved before there were towers has none.
    const value = key === "towers" ? (given[key] ?? DEFAULT_LOOT_SETUP.towers) : given[key];
    if (typeof value !== "number" || !Number.isFinite(value)) return { error: `${key} must be a number` };
    const [low, high] = LIMITS[key];
    numbers[key] = Math.round(Math.min(high, Math.max(low, value)));
  }
  const songs = parsePresetSettings(given.songs);
  return "error" in songs ? { error: songs.error } : { ...numbers, musicOnly: given.musicOnly === true, songs: songs.settings };
}
