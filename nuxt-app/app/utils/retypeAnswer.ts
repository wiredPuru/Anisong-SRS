import { GRADING_CATEGORIES, type GradingCategory } from "./criterionGrading";
import { formatThemeSlot, normalizeThemeSlot } from "./themeSlotAnswer";

export const RETYPE_MISSED_STORAGE_KEY = "gaqSrs:retypeMissed";

export interface RetypePart {
  category: GradingCategory;
  label: string;
  /** What to type, as shown on screen. */
  target: string;
  /** Any of these counts, the target included. */
  accepted: string[];
}

export interface RetypeCard {
  animeTitleEnglish: string;
  animeTitleRomaji: string;
  animeTitleNative: string;
  songTitle: string;
  songTitleNative: string;
  artistName: string;
  themeSlot: string;
}

/** What has to be typed out before moving on: each part the round missed, in the usual order. */
export function retypeParts(card: RetypeCard, missed: readonly GradingCategory[]): RetypePart[] {
  const slot = normalizeThemeSlot(card.themeSlot);
  const slotLabel = slot ? formatThemeSlot(slot) : card.themeSlot;
  const parts: Record<GradingCategory, { label: string; names: string[] }> = {
    title: { label: "Anime", names: [card.animeTitleEnglish, card.animeTitleRomaji, card.animeTitleNative] },
    song: { label: "Song", names: [card.songTitle, card.songTitleNative] },
    slot: { label: "OP/ED", names: [slotLabel] },
    artist: { label: "Artist", names: [card.artistName] },
  };
  return GRADING_CATEGORIES.filter((category) => missed.includes(category)).flatMap((category) => {
    const accepted = parts[category].names.filter((name) => name.trim());
    // Nothing on the card to copy must never leave the round stuck.
    return accepted.length ? [{ category, label: parts[category].label, target: accepted[0]!, accepted }] : [];
  });
}

// Same rule as party mode's answerKey (server/utils/partyTyping.ts): symbols
// such as a star or a half-width dash cannot be typed on most keyboards.
function typingKey(text: string): string {
  const plain = text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").normalize("NFKC").toLowerCase();
  return plain.replace(/[^\p{L}\p{N}]/gu, "") || plain.trim();
}

function slotKey(text: string): string {
  return typingKey(text).replace(/^opening/, "op").replace(/^ending/, "ed").replace(/^insertsong$/, "insert");
}

/** Whether the typed text is the whole answer. Case, spacing, punctuation and accents never matter. */
export function retypeMatches(part: RetypePart, typed: string): boolean {
  const key = part.category === "slot" ? slotKey : typingKey;
  const answer = key(typed);
  if (!answer) return false;
  // "SPY×FAMILY" can be typed with an x or without one.
  return part.accepted.some((name) => key(name) === answer || key(name.replace(/×/g, "x")) === answer);
}
