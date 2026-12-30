import { describeCriterion, type GradingCategory, type GradingCriterion } from "./criterionGrading";

/** A song that used up some of a deck's new cards today and is in another of My decks too (server/utils/sharedToday.ts). */
export interface SharedSong {
  cardId: number;
  songTitle: string;
  animeTitle: string;
  themeSlot: string;
  parts: GradingCategory[];
  alsoIn: { label: string; criterion: GradingCriterion }[];
}

interface StartedDeck {
  label: string;
  startedToday: number;
  sharedToday: SharedSong[];
  day: unknown;
}

/** Another deck by name; the same deck's other version by what it is graded on. */
export function otherDeckNames(own: string, song: SharedSong): string[] {
  return [...new Set(song.alsoIn.map(({ label, criterion }) => (label === own ? `${label} (${describeCriterion(criterion).chip})` : label)))];
}

/**
 * Why a deck has fewer new cards left than its daily number, when other decks
 * have a part in it. Null when they do not, or when the deck is done for the day
 * through study of its own.
 */
export function describeSharedToday(deck: StartedDeck): string | null {
  const shared = deck.sharedToday.reduce((total, song) => total + song.parts.length, 0);
  if (!shared || (deck.day && shared < deck.startedToday)) return null;
  const names = [...new Set(deck.sharedToday.flatMap((song) => otherDeckNames(deck.label, song)))];
  const where = names.length === 1 ? names[0] : `${names.length} other decks`;
  return shared === deck.startedToday ? `${shared} already started today, also in ${where}` : `${deck.startedToday} started today, ${shared} also in ${where}`;
}
