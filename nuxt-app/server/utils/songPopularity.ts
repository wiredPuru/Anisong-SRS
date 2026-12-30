import type { PlaylistTheme } from "../lib/animethemesPlaylists.ts";
import { foldTitle } from "./karaokeMatch.ts";

export const SONG_POPULARITIES = ["any", "liked", "favorites"] as const;
export type SongPopularity = (typeof SONG_POPULARITIES)[number];
export type PopularLevel = Exclude<SongPopularity, "any">;

/** How many AnimeThemes playlists a song has to be in. */
export const MIN_PLAYLISTS: Record<PopularLevel, number> = { liked: 20, favorites: 100 };

/** Undefined, as from anything saved before the choice existed, is any song; null is not a choice. */
export function parseSongPopularity(value: unknown): SongPopularity | null {
  if (value === undefined) return "any";
  return SONG_POPULARITIES.find((level) => level === value) ?? null;
}

export interface SongRef {
  aniListId: number | null;
  titles: (string | null)[];
  animethemesThemeId?: number | null;
}

export interface PopularSongs {
  aniListIds: number[];
  has(song: SongRef): boolean;
}

// AnimeThemes writes the particle "wo" where AnisongDB writes "o".
export const titleKey = (title: string) => foldTitle(title.replace(/\bwo\b/gi, "o"));

/** Matched on show and title, never on slot: AnisongDB and AnimeThemes number openings differently. */
export function popularSongs(themes: PlaylistTheme[]): PopularSongs {
  const themeIds = new Set(themes.map((theme) => theme.themeId));
  const titles = new Map<number, Set<string>>();
  for (const theme of themes) {
    for (const id of theme.aniListIds) {
      const known = titles.get(id) ?? new Set<string>();
      for (const title of theme.titles) known.add(titleKey(title));
      known.delete("");
      titles.set(id, known);
    }
  }
  return {
    aniListIds: [...titles.keys()],
    has({ aniListId, titles: names, animethemesThemeId }) {
      if (animethemesThemeId != null && themeIds.has(animethemesThemeId)) return true;
      const known = aniListId === null ? undefined : titles.get(aniListId);
      return known !== undefined && names.some((name) => name !== null && known.has(titleKey(name)));
    },
  };
}
