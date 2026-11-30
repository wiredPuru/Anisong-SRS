import { ProviderUnavailableError } from "./graphql.ts";
import { USER_AGENT } from "../utils/mediaDownload.ts";
import { assertOnline } from "../utils/networkMode.ts";
import type { LyricsCandidate } from "../utils/lyrics.ts";

const LRCLIB_SEARCH = "https://lrclib.net/api/search";
const LRCLIB_GET = "https://lrclib.net/api/get";
const FETCH_TIMEOUT_MS = 10_000;
const PROVIDER = "LRCLIB";

export interface LrclibRecord extends LyricsCandidate {
  artistName: string;
}

export function lrclibSearchUrl(trackName: string, artistName: string): string {
  const params = new URLSearchParams({ track_name: trackName, artist_name: artistName });
  return `${LRCLIB_SEARCH}?${params}`;
}

function optionalText(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function toRecord(value: unknown): LrclibRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const entry = value as Record<string, unknown>;
  if (typeof entry.id !== "number" || typeof entry.trackName !== "string") return null;
  return {
    id: entry.id,
    trackName: entry.trackName,
    artistName: typeof entry.artistName === "string" ? entry.artistName : "",
    duration: typeof entry.duration === "number" ? entry.duration : 0,
    instrumental: entry.instrumental === true,
    plainLyrics: optionalText(entry.plainLyrics),
    syncedLyrics: optionalText(entry.syncedLyrics),
  };
}

// Undefined for a 404, so each caller decides what "not found" means.
async function getJson(url: string): Promise<unknown> {
  assertOnline();
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new ProviderUnavailableError(PROVIDER);
  }
  if (response.status === 404) return undefined;
  if (!response.ok) throw new ProviderUnavailableError(PROVIDER);
  try {
    return await response.json();
  } catch {
    throw new ProviderUnavailableError(PROVIDER);
  }
}

export async function searchLrclib(trackName: string, artistName: string): Promise<LrclibRecord[]> {
  const body = await getJson(lrclibSearchUrl(trackName, artistName));
  if (!Array.isArray(body)) return [];
  return body.map(toRecord).filter((record): record is LrclibRecord => record !== null);
}

export async function getLrclibRecord(id: number): Promise<LrclibRecord | null> {
  const body = await getJson(`${LRCLIB_GET}/${id}`);
  return body === undefined ? null : toRecord(body);
}

// A romaji title and a native title each find versions the other misses.
export async function searchSongLyrics(titles: string[], artistName: string): Promise<LrclibRecord[]> {
  const unique = [...new Set(titles.map((title) => title.trim()).filter((title) => title !== ""))];
  const results = await Promise.all(unique.map((title) => searchLrclib(title, artistName)));
  const seen = new Set<number>();
  return results.flat().filter((record) => !seen.has(record.id) && seen.add(record.id));
}
