import { eq, inArray } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, card, song } from "../db/schema.ts";
import type { GradingCategory } from "./gradingCriterion.ts";
import { bySchedule, listIntroducedToday, type DeckFeed } from "./newCards.ts";

/** A song that used up some of a deck's new cards today and is in another of My decks too. */
export interface SharedSong {
  cardId: number;
  songTitle: string;
  animeTitle: string;
  themeSlot: string;
  /** What was started on it today, of what the deck learns. */
  parts: GradingCategory[];
  /** The other entries of My decks that learn the same thing from it. */
  alsoIn: number[];
}

export interface StartedToday {
  /** Things started today, the number taken off the deck's new cards. */
  started: number;
  shared: SharedSong[];
}

/**
 * What each entry of My decks started today, by my_deck row. Progress is shared
 * between decks and a review does not record which one it came from, so a song in
 * two decks counts in both, unless one of them keeps its own schedule.
 */
export function getStartedToday(feeds: readonly DeckFeed[]): Map<number, StartedToday> {
  const result = new Map(feeds.map((feed) => [feed.id, { started: 0, shared: [] as SharedSong[] }]));
  const groups = bySchedule(feeds).flatMap(([schedule, group]) =>
    [...new Set(group.flatMap((feed) => feed.serves))].map((category) => ({ schedule, category, decks: group.filter((feed) => feed.serves.includes(category)) })),
  );
  for (const { schedule, category, decks } of groups) {
    const introduced = listIntroducedToday(decks, category, schedule);
    for (const [id, cardIds] of introduced) {
      const entry = result.get(id)!;
      entry.started += cardIds.length;
      for (const cardId of cardIds) {
        const others = [...introduced].filter(([other, theirs]) => other !== id && theirs.includes(cardId)).map(([other]) => other);
        if (!others.length) continue;
        const known = entry.shared.find((row) => row.cardId === cardId);
        if (known) {
          known.parts.push(category);
          known.alsoIn = [...new Set([...known.alsoIn, ...others])];
        } else {
          entry.shared.push({ cardId, songTitle: "", animeTitle: "", themeSlot: "", parts: [category], alsoIn: others });
        }
      }
    }
  }

  const rows = [...result.values()].flatMap((entry) => entry.shared);
  if (rows.length) {
    const songs = db
      .select({ cardId: card.id, songTitle: song.title, animeTitle: anime.titleEnglish, themeSlot: song.themeSlot })
      .from(card)
      .innerJoin(song, eq(card.songId, song.id))
      .innerJoin(anime, eq(song.animeId, anime.id))
      .where(inArray(card.id, rows.map((row) => row.cardId)))
      .all();
    const byCard = new Map(songs.map((row) => [row.cardId, row]));
    for (const row of rows) Object.assign(row, byCard.get(row.cardId));
  }
  return result;
}
