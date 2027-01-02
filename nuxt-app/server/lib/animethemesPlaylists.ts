import { apiResponseCache, DAY_MS } from "../utils/apiCache.ts";
import { isRecord, postGraphQL, ProviderUnavailableError } from "./graphql.ts";

/** A theme people on AnimeThemes save to their playlists. */
export interface PlaylistTheme {
  themeId: number;
  aniListIds: number[];
  titles: string[];
}

const ENDPOINT = "https://graphql.animethemes.moe";
const PER_PAGE = 100;
const KEEP_MS = 14 * DAY_MS;
// It turns bursts away after about 20 requests, then lets them through again within seconds.
const TRIES = 4;
const TRY_AGAIN_MS = 3000;

const QUERY = `
  query ($after: String, $first: Int!) {
    mostPopularEntries(pagination: { first: $first, after: $after }) {
      pageInfo { hasNextPage endCursor }
      nodes { tracksCount theme { id type anime { resources { nodes { externalId site } } } song { title { romaji native } } } }
    }
  }
`;

interface PlaylistPage {
  themes: PlaylistTheme[];
  next: string | null;
}

/** One page of entries, most saved first; `next` is null once the entries fall below `min`. */
export function parsePlaylistPage(data: unknown, min: number): PlaylistPage {
  const page = isRecord(data) ? data.mostPopularEntries : null;
  if (!isRecord(page) || !Array.isArray(page.nodes) || !isRecord(page.pageInfo)) throw new ProviderUnavailableError("AnimeThemes");
  const { hasNextPage, endCursor } = page.pageInfo;
  const wanted = page.nodes.filter((entry) => isRecord(entry) && typeof entry.tracksCount === "number" && entry.tracksCount >= min);
  return {
    themes: wanted.flatMap((entry) => toTheme(entry) ?? []),
    next: wanted.length === page.nodes.length && hasNextPage === true && typeof endCursor === "string" ? endCursor : null,
  };
}

function toTheme(entry: unknown): PlaylistTheme | null {
  const theme = isRecord(entry) ? entry.theme : null;
  if (!isRecord(theme) || typeof theme.id !== "number" || theme.type === "IN") return null;
  const resources = isRecord(theme.anime) && isRecord(theme.anime.resources) ? theme.anime.resources.nodes : null;
  const title = isRecord(theme.song) && isRecord(theme.song.title) ? theme.song.title : {};
  return {
    themeId: theme.id,
    aniListIds: Array.isArray(resources) ? resources.flatMap((node) => (isRecord(node) && node.site === "ANILIST" && typeof node.externalId === "number" ? [node.externalId] : [])) : [],
    titles: [title.romaji, title.native].filter((text): text is string => typeof text === "string" && text !== ""),
  };
}

async function loadPage(min: number, after: string | null, tries = TRIES): Promise<PlaylistPage> {
  try {
    return parsePlaylistPage(await postGraphQL(ENDPOINT, "AnimeThemes", QUERY, { after, first: PER_PAGE }), min);
  } catch (error) {
    if (!(error instanceof ProviderUnavailableError) || tries <= 1) throw error;
    await new Promise((resolve) => setTimeout(resolve, Math.max(error.retryAfterMs, TRY_AGAIN_MS)));
    return loadPage(min, after, tries - 1);
  }
}

// One after another, so other AnimeThemes lookups still get through beside it.
async function loadAll(min: number): Promise<PlaylistTheme[]> {
  const themes: PlaylistTheme[] = [];
  let after: string | null = null;
  do {
    const page = await loadPage(min, after);
    themes.push(...page.themes);
    after = page.next;
  } while (after);
  // Each version of an opening is an entry of its own.
  return [...new Map(themes.map((theme) => [theme.themeId, theme])).values()];
}

/** Themes in at least `min` AnimeThemes playlists, kept for two weeks. */
export function fetchPlaylistThemes(min: number): Promise<PlaylistTheme[]> {
  return apiResponseCache.through("animethemes", { playlistThemes: min }, KEEP_MS, () => loadAll(min));
}
