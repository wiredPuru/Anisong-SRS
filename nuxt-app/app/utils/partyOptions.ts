// Hand-kept copies of server/utils/partyOptions.ts and partyThemeNote.ts.
export type AutoLevel = "veryEasy" | "easy" | "medium" | "hard";
export type AutoEffect = "none" | "random" | "randomMute" | "blur" | "pixelate" | "bubbles" | "mute";
export interface PartyBubbles {
  speed: number;
  size: number;
  count: number;
  pulse: number;
}
export interface PartyOptions {
  songArtistColors: boolean;
  snow: boolean;
  rulesSize: number;
  textShadow: number;
  songPart: { enabled: boolean; seconds: number };
  bubbles: PartyBubbles;
  buzzLock: { mode: "song" | "time"; seconds: number };
  randomBubbles: boolean;
  autoEffects: { enabled: boolean; levels: Record<AutoLevel, AutoEffect> };
}
export interface PartyThemeNote {
  overall: number | null;
  versions: number;
}

export const DEFAULT_BUBBLES: PartyBubbles = { speed: 100, size: 100, count: 100, pulse: 0 };
export const SONG_PART_RANGE = { min: 5, max: 300 };
export const BUZZ_LOCK_RANGE = { min: 1, max: 120 };
export const RULES_SIZE_RANGE = { min: 40, max: 150 };

export const BUBBLE_SLIDERS: readonly { id: keyof PartyBubbles; label: string; min: number; max: number }[] = [
  { id: "speed", label: "Fall speed", min: 25, max: 400 },
  { id: "size", label: "Circle size", min: 50, max: 400 },
  { id: "count", label: "How many", min: 25, max: 200 },
  { id: "pulse", label: "Pulse", min: 0, max: 100 },
];

export const AUTO_LEVEL_ROWS: readonly { id: AutoLevel; label: string; hint: string }[] = [
  { id: "veryEasy", label: "Very easy", hint: "the 100 most popular shows" },
  { id: "easy", label: "Easy", hint: "popular shows 101 to 500" },
  { id: "medium", label: "Medium", hint: "popular shows 501 to 1000" },
  { id: "hard", label: "Hard", hint: "everything else" },
];

export const AUTO_EFFECT_CHOICES: readonly { id: AutoEffect; label: string }[] = [
  { id: "none", label: "Nothing" },
  { id: "random", label: "Blur, pixelate or bubbles (random)" },
  { id: "randomMute", label: "Random effect, muted" },
  { id: "blur", label: "Blur" },
  { id: "pixelate", label: "Pixelate" },
  { id: "bubbles", label: "Bubbles" },
  { id: "mute", label: "Mute" },
];

const ORDINAL_RULES = new Intl.PluralRules("en", { type: "ordinal" });
const ORDINAL_ENDINGS: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "st", two: "nd", few: "rd" };
export const ordinal = (number: number) => `${number}${ORDINAL_ENDINGS[ORDINAL_RULES.select(number)] ?? "th"}`;

/** "OP1 · 15th overall": the slot with its number counting the show's earlier seasons too. */
export function slotWithOverall(slotLabel: string, note: PartyThemeNote | null | undefined): string {
  return note?.overall ? `${slotLabel} · ${ordinal(note.overall)} overall` : slotLabel;
}

/** "3 versions", or null for a theme that only ever aired one way. */
export function versionCountLabel(note: PartyThemeNote | null | undefined): string | null {
  return note && note.versions > 1 ? `${note.versions} versions` : null;
}
