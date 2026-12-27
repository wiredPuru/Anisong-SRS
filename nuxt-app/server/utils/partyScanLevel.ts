import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime } from "../db/schema.ts";
import { rankBand, rankIndex } from "./partyCatalogGrid.ts";
import { libraryTier } from "./partyEndless.ts";
import type { PartyQueueItem } from "./partyGame.ts";
import { popularityCutoffs } from "./popularityCutoffs.ts";
import { loadPopularityRanking } from "./popularityRanking.ts";
import { LEVEL_OF_BAND, levelOfTier, type ScanLevel } from "./scanLevels.ts";

/** By the show's AniList rank, or its saved popularity when the ranking cannot be loaded. */
export async function scanLevelOf({ aniListId }: PartyQueueItem): Promise<ScanLevel> {
  if (aniListId === undefined) return "hard";
  const ranking = await loadPopularityRanking();
  if (ranking) return LEVEL_OF_BAND[rankBand(aniListId, rankIndex(ranking))];
  const saved = db.select({ popularity: anime.popularity }).from(anime).where(eq(anime.aniListId, aniListId)).get();
  return levelOfTier(libraryTier(saved?.popularity ?? null, popularityCutoffs()));
}
