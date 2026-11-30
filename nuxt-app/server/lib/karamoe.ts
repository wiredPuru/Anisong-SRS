import { ProviderUnavailableError } from "./graphql.ts";
import { USER_AGENT } from "../utils/mediaDownload.ts";
import { assertOnline } from "../utils/networkMode.ts";

const KARAMOE_SEARCH = "https://kara.moe/api/karas/search";
const KARAMOE_LYRICS = "https://kara.moe/downloads/lyrics";
const SEARCH_SIZE = 20;
const FETCH_TIMEOUT_MS = 10_000;
const PROVIDER = "kara.moe";

export interface KaramoeRecord {
  kid: string;
  titles: string[];
  songTypes: string[];
  aniListIds: number[];
  singers: string[];
  durationSec: number | null;
  lyricsFile: string | null;
}

export function karamoeSearchUrl(text: string): string {
  const params = new URLSearchParams({ filter: text, size: String(SEARCH_SIZE) });
  return `${KARAMOE_SEARCH}?${params}`;
}

export function karamoeLyricsUrl(filename: string): string {
  return `${KARAMOE_LYRICS}/${encodeURIComponent(filename)}`;
}

function objects(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null)
    : [];
}

function names(value: unknown): string[] {
  return objects(value)
    .map((entry) => entry.name)
    .filter((name): name is string => typeof name === "string" && name !== "");
}

// Only the default version is used; other versions are out of scope (131).
function defaultLyricsFile(value: unknown): string | null {
  const files = objects(value).filter((entry) => typeof entry.filename === "string" && /^[\w.-]+\.ass$/i.test(entry.filename));
  const chosen = files.find((entry) => entry.default === true) ?? files[0];
  return chosen ? (chosen.filename as string) : null;
}

export function toKaramoeRecord(value: unknown): KaramoeRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const entry = value as Record<string, unknown>;
  if (typeof entry.kid !== "string" || entry.kid === "") return null;
  const titleMap = typeof entry.titles === "object" && entry.titles !== null ? (entry.titles as Record<string, unknown>) : {};
  const aniListIds = Array.isArray(entry.anilist_ids)
    ? entry.anilist_ids.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)
    : [];
  return {
    kid: entry.kid,
    titles: Object.values(titleMap).filter((title): title is string => typeof title === "string" && title.trim() !== ""),
    songTypes: names(entry.songtypes),
    aniListIds,
    singers: names(entry.singers),
    durationSec: typeof entry.duration === "number" && entry.duration > 0 ? entry.duration : null,
    lyricsFile: defaultLyricsFile(entry.lyrics_infos),
  };
}

async function get(url: string): Promise<Response | undefined> {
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
  return response;
}

export async function searchKaramoe(text: string): Promise<KaramoeRecord[]> {
  const response = await get(karamoeSearchUrl(text));
  if (!response) return [];
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ProviderUnavailableError(PROVIDER);
  }
  const content = typeof body === "object" && body !== null ? (body as Record<string, unknown>).content : undefined;
  return Array.isArray(content) ? content.map(toKaramoeRecord).filter((record): record is KaramoeRecord => record !== null) : [];
}

// Null for a file kara.moe no longer has.
export async function downloadKaramoeAss(filename: string): Promise<string | null> {
  const response = await get(karamoeLyricsUrl(filename));
  if (!response) return null;
  try {
    return await response.text();
  } catch {
    throw new ProviderUnavailableError(PROVIDER);
  }
}

// The romaji title and the native title each find karaokes the other misses.
export async function searchKaramoeTitles(titles: string[]): Promise<KaramoeRecord[]> {
  const unique = [...new Set(titles.map((title) => title.trim()).filter((title) => title !== ""))];
  const results = await Promise.all(unique.map((title) => searchKaramoe(title)));
  const seen = new Set<string>();
  return results.flat().filter((record) => !seen.has(record.kid) && seen.add(record.kid));
}
