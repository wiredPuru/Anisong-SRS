import { fetchAniListCompletedList } from "../lib/anilist.ts";
import type { ShowIds } from "../lib/anilistShows.ts";
import { fetchStudioShowIds } from "../lib/anilistStudios.ts";
import { fetchMalCompletedList } from "../lib/mal.ts";
import type { StudyFilters, StudyListSource } from "./studyFilters.ts";

const MAL_LIST_TTL_MS = 30 * 60 * 1000;

export interface ShowIdDeps {
  aniListCompleted: (username: string) => Promise<{ aniListId: number }[]>;
  malCompleted: (username: string) => Promise<{ malId: number }[]>;
  studioShows: (name: string) => Promise<number[]>;
}

const LIVE_DEPS: ShowIdDeps = {
  aniListCompleted: fetchAniListCompletedList,
  malCompleted: (username) => fetchMalCompletedList(username),
  studioShows: fetchStudioShowIds,
};

// AniList answers are cached by its client; MyAnimeList's are not.
let malList: { key: string; ids: number[]; fetchedAt: number } | null = null;

async function malListIds(source: StudyListSource, deps: ShowIdDeps): Promise<number[]> {
  const key = `${source.username}/${source.fetchedAt}`;
  if (malList?.key !== key || Date.now() - malList.fetchedAt >= MAL_LIST_TTL_MS) {
    const entries = await deps.malCompleted(source.username);
    malList = { key, ids: [...new Set(entries.map((entry) => entry.malId))], fetchedAt: Date.now() };
  }
  return malList.ids;
}

async function studioIds(studios: string[], deps: ShowIdDeps): Promise<Set<number>> {
  const ids = new Set<number>();
  for (const studio of studios) for (const id of await deps.studioShows(studio)) ids.add(id);
  return ids;
}

/** The shows the Studio and Anime list filters allow, from the whole catalog and the user's whole list. */
export async function resolveShowIds(filters: StudyFilters, deps: ShowIdDeps = LIVE_DEPS): Promise<ShowIds> {
  const { listSource, studios } = filters;
  const byStudio = studios.length ? await studioIds(studios, deps) : null;
  if (!listSource) return { aniListIds: byStudio && [...byStudio], malIds: null };
  if (listSource.site === "mal") return { aniListIds: byStudio && [...byStudio], malIds: await malListIds(listSource, deps) };
  const listed = [...new Set((await deps.aniListCompleted(listSource.username)).map((entry) => entry.aniListId))];
  return { aniListIds: byStudio ? listed.filter((id) => byStudio.has(id)) : listed, malIds: null };
}

/** Looks the ids up on first use and shares them; a failed lookup is tried again by the next call. */
export function lazyShowIds(filters: StudyFilters, deps: ShowIdDeps = LIVE_DEPS): () => Promise<ShowIds> {
  let ids: Promise<ShowIds> | null = null;
  return () => {
    ids ??= resolveShowIds(filters, deps).catch((error: unknown) => {
      ids = null;
      throw error;
    });
    return ids;
  };
}
