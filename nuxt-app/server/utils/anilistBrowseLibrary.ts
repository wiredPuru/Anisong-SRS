import { eq, inArray, sql } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, card, song } from "../db/schema.ts";
import type { AniListBrowseItem } from "../lib/anilistBrowse.ts";

export interface BrowseAnime extends Omit<AniListBrowseItem, "popularity"> {
  inLibrary: boolean;
  cardCount: number;
}

/** How many cards the library holds for each of these shows; one without cards is left out. */
export function countCardsByAniListId(aniListIds: number[]): Map<number, number> {
  if (aniListIds.length === 0) return new Map();
  return new Map(
    db
      .select({ aniListId: anime.aniListId, cardCount: sql<number>`count(${card.id})` })
      .from(card)
      .innerJoin(song, eq(card.songId, song.id))
      .innerJoin(anime, eq(song.animeId, anime.id))
      .where(inArray(anime.aniListId, aniListIds))
      .groupBy(anime.aniListId)
      .all()
      .map((row) => [row.aniListId, Number(row.cardCount)]),
  );
}

/** Marks each catalog result with whether the library holds cards for it. */
export function withLibraryFlags(items: AniListBrowseItem[]): BrowseAnime[] {
  const counts = countCardsByAniListId(items.map((item) => item.aniListId));
  return items.map(({ popularity: _popularity, ...item }) => {
    const cardCount = counts.get(item.aniListId) ?? 0;
    return { ...item, inLibrary: cardCount > 0, cardCount };
  });
}
