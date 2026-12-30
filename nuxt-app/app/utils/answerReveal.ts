import type { PartyAnswer } from "~/composables/usePartyDisplay";
import type { AppThemeId } from "./appTheme";
import { topAnimeTags } from "./animeMeta";
import { partyTheme, type PartyDisplayTheme, type PartyTheme } from "./partyThemes";

// Client copies of server/utils/afterAnswer.ts's values.
export type AfterAnswer = "details" | "card" | "bar";
export type AnswerCardTheme = "match" | PartyDisplayTheme;

const LOOK_FOR_APP: Record<AppThemeId, PartyDisplayTheme> = {
  christmas: "christmas",
  halloween: "moe",
  pastel: "moe",
  midnight: "neutral",
};

/** Party mode's look for Study's answer card; "match" goes with the app's own theme. */
export function answerCardLook(choice: AnswerCardTheme, app: AppThemeId): PartyTheme {
  return partyTheme(choice === "match" ? LOOK_FOR_APP[app] : choice);
}

export interface AnswerCardSource {
  animeTitleEnglish: string;
  animeTitleRomaji: string;
  animeTitleNative: string;
  songTitle: string;
  artistName: string;
  themeSlot: string;
  animeCoverImageUrl: string | null;
  animeYear: number | null;
  animeSeason: string | null;
  animeFormat: string | null;
  animeAverageScore: number | null;
  animeStudios: string[];
  animeTags: { name: string; rank: number }[];
}

/** A Study card as party mode's reveal shows it. */
export function answerFromCard(card: AnswerCardSource): PartyAnswer {
  return {
    animeTitleEnglish: card.animeTitleEnglish,
    animeTitleRomaji: card.animeTitleRomaji,
    animeTitleNative: card.animeTitleNative,
    songTitle: card.songTitle,
    artistName: card.artistName,
    themeSlot: card.themeSlot,
    coverImageUrl: card.animeCoverImageUrl,
    facts: {
      year: card.animeYear,
      season: card.animeSeason,
      format: card.animeFormat,
      studios: card.animeStudios,
      averageScore: card.animeAverageScore,
      tags: topAnimeTags(card.animeTags),
    },
  };
}

/** The other titles under the main one, each only once, whatever its capitals. */
export function otherTitles(answer: Pick<PartyAnswer, "animeTitleEnglish" | "animeTitleRomaji" | "animeTitleNative">): { romaji: string | null; native: string | null } {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const { animeTitleEnglish: english, animeTitleRomaji: romaji, animeTitleNative: native } = answer;
  return {
    romaji: romaji && !same(romaji, english) ? romaji : null,
    native: native && !same(native, english) && !same(native, romaji) ? native : null,
  };
}

export const CARD_SIZE_MIN = 0.5;
export const CARD_SIZE_MAX = 2;

/** A saved card size, or the normal size for anything unreadable. */
export function parseCardSize(raw: string | null): number {
  const size = raw ? Number(raw) : NaN;
  return size >= CARD_SIZE_MIN && size <= CARD_SIZE_MAX ? size : 1;
}

/** The size after dragging a top corner. `outward` and `up` are px away from the
 *  card's middle and base. The strip is full width at its normal size, so past
 *  that only its height can follow the pointer; whichever moved further decides. */
export function dragCardSize(start: number, outward: number, up: number, card: { width: number; height: number }): number {
  if (card.width <= 0 || card.height <= 0) return start;
  const across = outward / (card.width / 2);
  const along = up / card.height;
  const size = start * (1 + (Math.abs(across) > Math.abs(along) ? across : along));
  return Math.min(CARD_SIZE_MAX, Math.max(CARD_SIZE_MIN, size));
}

/** How the strip is laid out at a size: a bigger one stays the full width but wraps
 *  sooner, and one too tall for the picture is drawn smaller. */
export function cardLayout(size: number, cardHeight: number, roomHeight: number): { widthPercent: number; scale: number } {
  const drawn = cardHeight * size;
  return {
    widthPercent: (100 * Math.min(1, size)) / size,
    scale: drawn > roomHeight && roomHeight > 0 ? size * (roomHeight / drawn) : size,
  };
}
