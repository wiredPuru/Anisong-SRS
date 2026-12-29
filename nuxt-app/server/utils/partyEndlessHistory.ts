import { desc, lte } from "drizzle-orm";
import { db } from "../db/client.ts";
import { partyEndlessPlay } from "../db/schema.ts";
import { SERIES_WAIT } from "./endlessSpacing.ts";

/** A song played while endless was on, kept so the next party knows it. */
export interface EndlessPlay {
  aniListId: number | null;
  title: string;
  artist: string;
}

/** The songs series still wait on, oldest first. */
export function loadEndlessPlays(): EndlessPlay[] {
  try {
    return db
      .select({ aniListId: partyEndlessPlay.aniListId, title: partyEndlessPlay.title, artist: partyEndlessPlay.artist })
      .from(partyEndlessPlay)
      .orderBy(desc(partyEndlessPlay.id))
      .limit(SERIES_WAIT)
      .all()
      .reverse();
  } catch {
    return [];
  }
}

export function storeEndlessPlay({ aniListId, title, artist }: EndlessPlay): void {
  try {
    const { id } = db.insert(partyEndlessPlay).values({ aniListId, title, artist }).returning({ id: partyEndlessPlay.id }).get();
    db.delete(partyEndlessPlay).where(lte(partyEndlessPlay.id, id - SERIES_WAIT)).run();
  } catch {
    // A failed save only means the next party does not know this song was played.
  }
}
