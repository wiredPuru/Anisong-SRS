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
  query ($page: Int, $first: Int!, $min: Mixed) {
    animethemeentryPagination(first: $first, page: $page, sort: [TRACKS_COUNT_DESC], where: { column: TRACKS_COUNT, operator: GTE, value: $min }) {
      paginatorInfo { lastPage }
      data { animetheme { id anime { resources(site: ANILIST) { nodes { externalId } } } song { title { romaji native } } } }
    }
  }
`;

export function parsePlaylistPage(data: unknown): { themes: PlaylistTheme[]; lastPage: number } {
  const page = isRecord(data) ? data.animethemeentryPagination : null;
  if (!isRecord(page) || !Array.isArray(page.data) || !isRecord(page.paginatorInfo) || typeof page.paginatorInfo.lastPage !== "number") {
    throw new ProviderUnavailableError("AnimeThemes");
  }
  return { themes: page.data.flatMap((entry) => toTheme(entry) ?? []), lastPage: page.paginatorInfo.lastPage };
}

function toTheme(entry: unknown): PlaylistTheme | null {
  const theme = isRecord(entry) ? entry.animetheme : null;
  if (!isRecord(theme) || typeof theme.id !== "number") return null;
  const resources = isRecord(theme.anime) && isRecord(theme.anime.resources) ? theme.anime.resources.nodes : null;
  const title = isRecord(theme.song) && isRecord(theme.song.title) ? theme.song.title : {};
  return {
    themeId: theme.id,
    aniListIds: Array.isArray(resources) ? resources.flatMap((node) => (isRecord(node) && typeof node.externalId === "number" ? [node.externalId] : [])) : [],
    titles: [title.romaji, title.native].filter((text): text is string => typeof text === "string" && text !== ""),
  };
}

async function loadPage(min: number, page: number, tries = TRIES): Promise<{ themes: PlaylistTheme[]; lastPage: number }> {
  try {
    return parsePlaylistPage(await postGraphQL(ENDPOINT, "AnimeThemes", QUERY, { page, first: PER_PAGE, min }));
  } catch (error) {
    if (!(error instanceof ProviderUnavailableError) || tries <= 1) throw error;
    await new Promise((resolve) => setTimeout(resolve, Math.max(error.retryAfterMs, TRY_AGAIN_MS)));
    return loadPage(min, page, tries - 1);
  }
}

// One after another, so other AnimeThemes lookups still get through beside it.
async function loadAll(min: number): Promise<PlaylistTheme[]> {
  const { themes, lastPage } = await loadPage(min, 1);
  for (let page = 2; page <= lastPage; page++) themes.push(...(await loadPage(min, page)).themes);
  // Each version of an opening is an entry of its own.
  return [...new Map(themes.map((theme) => [theme.themeId, theme])).values()];
}

/** Themes in at least `min` AnimeThemes playlists, kept for two weeks. */
export function fetchPlaylistThemes(min: number): Promise<PlaylistTheme[]> {
  return apiResponseCache.through("animethemes", { playlistThemes: min }, KEEP_MS, () => loadAll(min));
}
