import type { AniListAnime } from "../lib/anilist.ts";
import { countCardsByAniListId } from "./anilistBrowseLibrary.ts";

/** A show on a user's list, offered for import. */
export interface ListShow {
  aniListId: number;
  titleRomaji: string;
  titleEnglish: string | null;
  titleNative: string | null;
  coverImageUrl: string | null;
  cardCount: number;
}

/** The list as the import window shows it: each show once, with the cards it already has. */
export function toListShows(list: AniListAnime[]): ListShow[] {
  const counts = countCardsByAniListId(list.map((show) => show.aniListId));
  const shows = new Map<number, ListShow>();
  for (const { aniListId, titleRomaji, titleEnglish, titleNative, coverImageUrl } of list) {
    if (!shows.has(aniListId)) shows.set(aniListId, { aniListId, titleRomaji, titleEnglish, titleNative, coverImageUrl, cardCount: counts.get(aniListId) ?? 0 });
  }
  return [...shows.values()];
}
