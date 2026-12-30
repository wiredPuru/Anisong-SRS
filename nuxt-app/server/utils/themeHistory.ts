import { buildThemeHistory } from "./partyThemeHistory.ts";
import { loadSeriesShows, type SeriesLookup } from "./partyThemeHistoryLoad.ts";
import { type LibraryHistoryShow, markLibrary } from "./themeHistoryPick.ts";

export interface ThemeHistoryRequest {
  aniListId: number;
  animeTitle: string;
  songTitle: string;
  artistName: string;
  themeSlot: string;
}

export interface ThemeHistoryReply {
  shows: LibraryHistoryShow[];
  /** False when a provider did not answer or the app is offline, so songs may be missing. */
  complete: boolean;
}

/** A site that never answers must not leave every later request waiting on it too. */
const LOOKUP_LIMIT_MS = 25_000;

const running = new Map<number, Promise<SeriesLookup>>();

function withinLimit<T>(lookup: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("The openings and endings lookup took too long")), LOOKUP_LIMIT_MS);
  });
  return Promise.race([lookup, limit]).finally(() => clearTimeout(timer));
}

function seriesOf(aniListId: number, again: boolean): Promise<SeriesLookup> {
  const lookup = running.get(aniListId) ?? withinLimit(loadSeriesShows(aniListId, again)).finally(() => running.delete(aniListId));
  running.set(aniListId, lookup);
  return lookup;
}

/**
 * Every opening and ending of a song's show and its other seasons, the list
 * party mode shows, for Study and Listen. `again` asks the sites even when the
 * list is saved.
 */
export async function getThemeHistory(song: ThemeHistoryRequest, again = false): Promise<ThemeHistoryReply> {
  const { shows, complete } = await seriesOf(song.aniListId, again);
  return { shows: markLibrary(buildThemeHistory(shows, song)), complete };
}

const MAX_TEXT = 500;

export function parseThemeHistoryQuery(query: Record<string, unknown>): ThemeHistoryRequest | { error: string } {
  const aniListId = Number(query.aniListId);
  if (typeof query.aniListId !== "string" || !Number.isInteger(aniListId) || aniListId < 1) return { error: "aniListId must be a positive whole number" };
  const text = (value: unknown) => (typeof value === "string" ? value.slice(0, MAX_TEXT) : "");
  const [animeTitle, songTitle, artistName, themeSlot] = [text(query.animeTitle), text(query.songTitle), text(query.artistName), text(query.themeSlot)];
  if (!animeTitle || !songTitle || !themeSlot) return { error: "animeTitle, songTitle and themeSlot are required" };
  return { aniListId, animeTitle, songTitle, artistName, themeSlot };
}
