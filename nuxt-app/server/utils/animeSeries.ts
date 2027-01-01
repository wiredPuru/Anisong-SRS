import { db } from "../db/client.ts";
import { animeRelation } from "../db/schema.ts";
import { ANILIST_RELATIONS_BATCH, fetchRelatedAnime } from "../lib/anilist.ts";
import { getOfflineMode } from "./mediaLibrary.ts";
import { createSeriesIndex, type SeriesIndex } from "./seriesIndex.ts";

/** Steps outward from a show, so seasons far apart still meet. */
const MAX_STEPS = 3;
const LIBRARY_PAUSE_MS = 2500;
const LIBRARY_RETRY_MS = 10 * 60 * 1000;

let index: SeriesIndex | null = null;
// What AniList says alone, with nothing joined because its titles look alike.
let related: SeriesIndex | null = null;
let libraryRunning = false;
let libraryRetryAt = 0;

function series(): SeriesIndex {
  if (index) return index;
  index = createSeriesIndex();
  related = createSeriesIndex();
  for (const row of db.select().from(animeRelation).all()) {
    index.add(row.aniListId, row.related);
    related.add(row.aniListId, row.related);
  }
  return index;
}

/** The shows AniList links to this one share a number; null while nothing is known about it. */
export function familyOfShow(aniListId: number): number | null {
  series();
  const family = related!.keyOf(aniListId);
  return related!.knows(aniListId) || family !== aniListId ? family : null;
}

export function seriesOfShow(aniListId: number, title?: string): number {
  if (title) series().addTitle(aniListId, title);
  return series().keyOf(aniListId);
}

async function lookUp(aniListIds: number[]): Promise<void> {
  const found = await fetchRelatedAnime(aniListIds);
  for (const aniListId of aniListIds) {
    // A show AniList no longer lists is saved too, or it would be asked about every time.
    const shows = found.get(aniListId) ?? [];
    db.insert(animeRelation).values({ aniListId, related: shows }).onConflictDoUpdate({ target: animeRelation.aniListId, set: { related: shows } }).run();
    series().add(aniListId, shows);
    related!.add(aniListId, shows);
  }
}

/** Finds out which series these shows belong to; after a failed lookup their titles decide. */
export async function loadSeries(aniListIds: number[]): Promise<void> {
  if (getOfflineMode()) return;
  try {
    let wanted = [...new Set(aniListIds)];
    const seen = new Set<number>();
    for (let step = 0; step < MAX_STEPS && wanted.length; step++) {
      const missing = wanted.filter((id) => !series().knows(id)).slice(0, ANILIST_RELATIONS_BATCH);
      if (missing.length) await lookUp(missing);
      wanted.forEach((id) => seen.add(id));
      const known = wanted.filter((id) => series().knows(id));
      wanted = series().unknownRelated(known).filter((id) => !seen.has(id));
    }
  } catch {
    // Asked again with the next songs that need it.
  }
}

/** Looks up the library's shows in the background, slowly enough to leave AniList free for everything else. Only the first time takes a while. */
export async function loadLibrarySeries(aniListIds: number[]): Promise<void> {
  if (libraryRunning || Date.now() < libraryRetryAt || getOfflineMode()) return;
  const missing = [...new Set(aniListIds)].filter((id) => !series().knows(id));
  if (!missing.length) return;
  libraryRunning = true;
  try {
    for (let at = 0; at < missing.length; at += ANILIST_RELATIONS_BATCH) {
      if (at) await new Promise((resolve) => setTimeout(resolve, LIBRARY_PAUSE_MS));
      await lookUp(missing.slice(at, at + ANILIST_RELATIONS_BATCH));
    }
  } catch {
    libraryRetryAt = Date.now() + LIBRARY_RETRY_MS;
  } finally {
    libraryRunning = false;
  }
}
