import { isRecord, postGraphQL, ProviderUnavailableError } from "./graphql.ts";
import { apiResponseCache, DAY_MS } from "../utils/apiCache.ts";
import { assertOnline } from "../utils/networkMode.ts";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";

export interface AnimeTag {
  name: string;
  rank: number;
}

export const ANIME_SEASONS = ["WINTER", "SPRING", "SUMMER", "FALL"] as const;
export type AnimeSeason = (typeof ANIME_SEASONS)[number];

export interface AniListDetails {
  year: number | null;
  season: AnimeSeason | null;
  format: string | null;
  averageScore: number | null;
  popularity: number | null;
  genres: string[];
  tags: AnimeTag[];
  studios: string[];
}

export interface AniListAnime {
  aniListId: number;
  malId: number | null;
  titleRomaji: string;
  titleEnglish: string | null;
  titleNative: string | null;
  coverImageUrl: string | null;
  // Only the by-id queries select these; see DETAILS_FIELDS.
  details?: AniListDetails;
}

let unavailableUntil = 0;
let recoveryInFlight = false;

export const ANILIST_CACHE_TTL_MS = 14 * DAY_MS;

async function rawRequestAniList(
  query: string,
  variables: Record<string, unknown>,
  allowNotFound: boolean,
  validate: (data: Record<string, unknown> | null) => unknown,
): Promise<Record<string, unknown> | null> {
  assertOnline();
  if (Date.now() < unavailableUntil || recoveryInFlight) {
    throw new ProviderUnavailableError("AniList", Math.max(0, unavailableUntil - Date.now()));
  }
  const availabilityAtStart = unavailableUntil;
  const recovering = unavailableUntil > 0;
  if (recovering) recoveryInFlight = true;
  try {
    const result = await postGraphQL(ANILIST_ENDPOINT, "AniList", query, variables, allowNotFound);
    validate(result);
    if (unavailableUntil === availabilityAtStart) unavailableUntil = 0;
    return result;
  } catch (error) {
    if (error instanceof ProviderUnavailableError) {
      unavailableUntil = Math.max(unavailableUntil, Date.now() + Math.max(60_000, error.retryAfterMs));
    }
    throw error;
  } finally {
    if (recovering) recoveryInFlight = false;
  }
}

// The raw answer is what gets cached, but only after it parses, so a malformed
// reply is never stored. An expired entry still answers while AniList is
// rate-limiting or down.
export async function requestAniList<T>(
  query: string,
  variables: Record<string, unknown>,
  parse: (data: Record<string, unknown> | null) => T,
  allowNotFound = false,
  cacheTtlMs = ANILIST_CACHE_TTL_MS,
): Promise<T> {
  assertOnline();
  const raw = await apiResponseCache.through("anilist", { query, variables, allowNotFound }, cacheTtlMs, () =>
    rawRequestAniList(query, variables, allowNotFound, parse),
  );
  return parse(raw);
}

const SEARCH_QUERY = `
  query ($search: String, $perPage: Int, $sort: [MediaSort]) {
    Page(perPage: $perPage) {
      media(search: $search, type: ANIME, sort: $sort) {
        id
        title { romaji english native }
      }
    }
  }
`;

// Study filters (feature 76) read these. seasonYear is null for most movies
// and OVAs, which is why startDate.year is selected as its fallback.
const DETAILS_FIELDS = `
      season
      seasonYear
      startDate { year }
      format
      averageScore
      popularity
      genres
      tags { name rank }
      studios(isMain: true) { nodes { name } }
`;

const BY_ID_QUERY = `
  query ($id: Int) {
    Media(id: $id, type: ANIME) {
      id
      idMal
      title { romaji english native }
      coverImage { large }
      ${DETAILS_FIELDS}
    }
  }
`;

const isNullableInt = (value: unknown): value is number | null | undefined => value == null || (typeof value === "number" && Number.isSafeInteger(value));

function isTag(tag: unknown): tag is AnimeTag {
  return isRecord(tag) && typeof tag.name === "string" && typeof tag.rank === "number" && Number.isFinite(tag.rank);
}

// Undefined when the query did not select the details, so a search result is
// never mistaken for an anime AniList reported as having no genres or tags.
function toAniListDetails(media: Record<string, unknown>): AniListDetails | undefined {
  if (!("genres" in media)) return undefined;
  const { season, seasonYear, startDate, format, averageScore, popularity, genres, tags } = media;
  if (!isNullableInt(seasonYear) || !isNullableInt(averageScore) || !isNullableInt(popularity) || (format != null && typeof format !== "string") ||
    (startDate != null && (!isRecord(startDate) || !isNullableInt(startDate.year))) ||
    !Array.isArray(genres) || !genres.every((genre) => typeof genre === "string") ||
    !Array.isArray(tags) || !tags.every(isTag)) {
    throw new ProviderUnavailableError("AniList");
  }
  const startYear = isRecord(startDate) && typeof startDate.year === "number" ? startDate.year : null;
  return {
    year: seasonYear ?? startYear,
    // An unexpected value becomes null rather than failing the whole import.
    season: ANIME_SEASONS.find((known) => known === season) ?? null,
    format: format ?? null,
    averageScore: averageScore ?? null,
    popularity: popularity ?? null,
    genres,
    tags: tags.map(({ name, rank }) => ({ name, rank })),
    studios: toStudioNames(media.studios),
  };
}

// Display-only, so an odd studios shape degrades to none rather than failing
// the import the way a bad filter field does.
function toStudioNames(studios: unknown): string[] {
  if (!isRecord(studios) || !Array.isArray(studios.nodes)) return [];
  const names = studios.nodes.flatMap((node) => (isRecord(node) && typeof node.name === "string" && node.name.trim() ? [node.name.trim()] : []));
  return [...new Set(names)];
}

function toAniListAnime(media: unknown): AniListAnime {
  if (!isRecord(media) || !Number.isSafeInteger(media.id) || Number(media.id) <= 0 ||
    !isRecord(media.title) || typeof media.title.romaji !== "string" || !media.title.romaji.trim() ||
    ![media.title.english, media.title.native].every((title) => title == null || typeof title === "string") ||
    (media.idMal != null && (typeof media.idMal !== "number" || !Number.isSafeInteger(media.idMal) || media.idMal <= 0)) ||
    (media.coverImage != null && (!isRecord(media.coverImage) ||
      (media.coverImage.large != null && typeof media.coverImage.large !== "string")))) {
    throw new ProviderUnavailableError("AniList");
  }
  return {
    aniListId: Number(media.id),
    // Only the two by-id queries select idMal; the search and Completed-list
    // queries feed candidate pickers that re-fetch by id before importing.
    malId: typeof media.idMal === "number" ? media.idMal : null,
    titleRomaji: media.title.romaji,
    titleEnglish: typeof media.title.english === "string" ? media.title.english : null,
    titleNative: typeof media.title.native === "string" ? media.title.native : null,
    coverImageUrl: isRecord(media.coverImage) && typeof media.coverImage.large === "string" ? media.coverImage.large : null,
    details: toAniListDetails(media),
  };
}

/** `popularFirst` puts the best-known show on top; otherwise AniList's own order is kept. */
export async function searchAnimeOnAniList(query: string, popularFirst = false): Promise<AniListAnime[]> {
  return requestAniList(SEARCH_QUERY, { search: query, perPage: 10, ...(popularFirst ? { sort: ["POPULARITY_DESC"] } : {}) }, (data) => {
    if (!isRecord(data?.Page) || !Array.isArray(data.Page.media)) throw new ProviderUnavailableError("AniList");
    return data.Page.media.map(toAniListAnime);
  }, false, DAY_MS);
}

function parseAnime(data: Record<string, unknown> | null): AniListAnime | null {
  if (data === null || data.Media === null) return null;
  return toAniListAnime(data.Media);
}

export async function fetchAnimeFromAniList(aniListId: number): Promise<AniListAnime | null> {
  return requestAniList(BY_ID_QUERY, { id: aniListId }, (data) => {
    const anime = parseAnime(data);
    if (anime && anime.aniListId !== aniListId) throw new ProviderUnavailableError("AniList");
    return anime;
  }, true);
}

export async function fetchAnimeFromAniListFresh(aniListId: number): Promise<AniListAnime | null> {
  if (!Number.isSafeInteger(aniListId) || aniListId <= 0) throw new Error("Anime ID must be a positive integer.");
  const parse = (data: Record<string, unknown> | null) => {
    const anime = parseAnime(data);
    if (anime && (anime.aniListId !== aniListId || !anime.details)) throw new ProviderUnavailableError("AniList");
    return anime;
  };
  return parse(await rawRequestAniList(BY_ID_QUERY, { id: aniListId }, true, parse));
}

const COMPLETED_LIST_QUERY = `
  query ($userName: String, $status: MediaListStatus) {
    MediaListCollection(userName: $userName, type: ANIME, status: $status) {
      lists {
        entries {
          media {
            id
            title { romaji english native }
            coverImage { large }
          }
        }
      }
    }
  }
`;

export class AniListUserNotFoundError extends Error {}

export async function fetchAniListCompletedList(userName: string): Promise<AniListAnime[]> {
  return requestAniList(COMPLETED_LIST_QUERY, { userName, status: "COMPLETED" }, (data) => {
    if (data === null) throw new AniListUserNotFoundError(`AniList user "${userName}" not found`);
    const collection = data.MediaListCollection;
    if (!isRecord(collection) || !Array.isArray(collection.lists)) throw new ProviderUnavailableError("AniList");
    return collection.lists.flatMap((list: unknown) => {
      if (!isRecord(list) || !Array.isArray(list.entries)) throw new ProviderUnavailableError("AniList");
      return list.entries.map((entry: unknown) => toAniListAnime(isRecord(entry) ? entry.media : undefined));
    });
  }, true, 30 * 60_000);
}

const BY_MAL_ID_QUERY = `
  query ($idMal: Int) {
    Media(idMal: $idMal, type: ANIME) {
      id
      idMal
      title { romaji english native }
      coverImage { large }
      ${DETAILS_FIELDS}
    }
  }
`;

// Used to resolve a MyAnimeList id (from the MAL Completed-list import) to its
// AniList counterpart, since every Anime row in this app is keyed by
// aniListId, not a MAL id. type: ANIME disambiguates idMal, which is not
// unique across AniList's anime/manga media pool on its own.
export async function fetchAnimeFromAniListByMalId(malId: number): Promise<AniListAnime | null> {
  return requestAniList(BY_MAL_ID_QUERY, { idMal: malId }, parseAnime, true);
}

// AniList's Page caps perPage at 50.
export const ANILIST_DETAILS_BATCH_SIZE = 50;

const MEDIA_FIELDS = `
        id
        idMal
        title { romaji english native }
        coverImage { large }
        ${DETAILS_FIELDS}
`;
const MANY_QUERIES = {
  id: `query ($ids: [Int], $perPage: Int) { Page(perPage: $perPage) { media(id_in: $ids, type: ANIME) { ${MEDIA_FIELDS} } } }`,
  idMal: `query ($ids: [Int], $perPage: Int) { Page(perPage: $perPage) { media(idMal_in: $ids, type: ANIME) { ${MEDIA_FIELDS} } } }`,
};
const lookupParts = { id: (id: number) => ({ query: BY_ID_QUERY, variables: { id }, allowNotFound: true }), idMal: (idMal: number) => ({ query: BY_MAL_ID_QUERY, variables: { idMal }, allowNotFound: true }) };

/**
 * Looks many shows up at once and keeps the answers for the lookups above, so a
 * long list does not run into AniList's rate limit one show at a time.
 */
export async function rememberAnime(ids: number[], by: "id" | "idMal"): Promise<void> {
  const wanted = [...new Set(ids)].filter((id) => !apiResponseCache.isFresh("anilist", lookupParts[by](id)));
  for (let start = 0; start < wanted.length; start += ANILIST_DETAILS_BATCH_SIZE) {
    const batch = wanted.slice(start, start + ANILIST_DETAILS_BATCH_SIZE);
    const data = await rawRequestAniList(MANY_QUERIES[by], { ids: batch, perPage: ANILIST_DETAILS_BATCH_SIZE }, false, (reply) => {
      if (!isRecord(reply?.Page) || !Array.isArray(reply.Page.media)) throw new ProviderUnavailableError("AniList");
      reply.Page.media.forEach(toAniListAnime);
    });
    for (const media of (data!.Page as { media: { id: number; idMal: number | null }[] }).media) {
      apiResponseCache.remember("anilist", lookupParts.id(media.id), ANILIST_CACHE_TTL_MS, { Media: media });
      if (media.idMal) apiResponseCache.remember("anilist", lookupParts.idMal(media.idMal), ANILIST_CACHE_TTL_MS, { Media: media });
    }
  }
}

const DETAILS_BATCH_QUERY = `
  query ($ids: [Int], $perPage: Int) {
    Page(perPage: $perPage) {
      media(id_in: $ids, type: ANIME) {
        id
        coverImage { large }
        ${DETAILS_FIELDS}
      }
    }
  }
`;

// An id AniList does not return is simply absent from the map. Batches run
// sequentially so a large library shares the rate-limit cooldown politely.
// Cover URLs go into `covers` rather than the details, which are written to the
// library as they come.
export async function fetchAnimeDetailsByIds(ids: number[], covers?: Map<number, string>): Promise<Map<number, AniListDetails>> {
  const found = new Map<number, AniListDetails>();
  for (let start = 0; start < ids.length; start += ANILIST_DETAILS_BATCH_SIZE) {
    const batch = ids.slice(start, start + ANILIST_DETAILS_BATCH_SIZE);
    const media = await requestAniList(DETAILS_BATCH_QUERY, { ids: batch, perPage: ANILIST_DETAILS_BATCH_SIZE }, (data) => {
      if (!isRecord(data?.Page) || !Array.isArray(data.Page.media)) throw new ProviderUnavailableError("AniList");
      return data.Page.media;
    });
    for (const entry of media) {
      if (!isRecord(entry) || !Number.isSafeInteger(entry.id)) throw new ProviderUnavailableError("AniList");
      const details = toAniListDetails(entry);
      if (!details) throw new ProviderUnavailableError("AniList");
      found.set(Number(entry.id), details);
      if (isRecord(entry.coverImage) && typeof entry.coverImage.large === "string") covers?.set(Number(entry.id), entry.coverImage.large);
    }
  }
  return found;
}

const BY_MAL_IDS_QUERY = `
  query ($ids: [Int], $perPage: Int) {
    Page(perPage: $perPage) {
      media(idMal_in: $ids, type: ANIME) {
        id
        idMal
      }
    }
  }
`;

// Maps MyAnimeList ids to AniList ids 50 at a time, for callers that need only
// the mapping. A MAL id with no AniList counterpart is absent from the map.
export async function fetchAniListIdsByMalIds(malIds: number[]): Promise<Map<number, number>> {
  const found = new Map<number, number>();
  for (let start = 0; start < malIds.length; start += ANILIST_DETAILS_BATCH_SIZE) {
    const batch = malIds.slice(start, start + ANILIST_DETAILS_BATCH_SIZE);
    const media = await requestAniList(BY_MAL_IDS_QUERY, { ids: batch, perPage: ANILIST_DETAILS_BATCH_SIZE }, (data) => {
      if (!isRecord(data?.Page) || !Array.isArray(data.Page.media)) throw new ProviderUnavailableError("AniList");
      return data.Page.media;
    });
    for (const entry of media) {
      if (!isRecord(entry) || !Number.isSafeInteger(entry.id) || !Number.isSafeInteger(entry.idMal)) {
        throw new ProviderUnavailableError("AniList");
      }
      found.set(Number(entry.idMal), Number(entry.id));
    }
  }
  return found;
}

const MAL_IDS_QUERY = `
  query ($ids: [Int], $perPage: Int) {
    Page(perPage: $perPage) {
      media(id_in: $ids, type: ANIME) {
        id
        idMal
      }
    }
  }
`;

/** The other way round. A show AniList links to no MAL id is absent. */
export async function fetchMalIdsByAniListIds(aniListIds: number[]): Promise<Map<number, number>> {
  const found = new Map<number, number>();
  for (let start = 0; start < aniListIds.length; start += ANILIST_DETAILS_BATCH_SIZE) {
    const batch = aniListIds.slice(start, start + ANILIST_DETAILS_BATCH_SIZE);
    const media = await requestAniList(MAL_IDS_QUERY, { ids: batch, perPage: ANILIST_DETAILS_BATCH_SIZE }, (data) => {
      if (!isRecord(data?.Page) || !Array.isArray(data.Page.media)) throw new ProviderUnavailableError("AniList");
      return data.Page.media;
    });
    for (const entry of media) {
      if (isRecord(entry) && Number.isSafeInteger(entry.id) && Number.isSafeInteger(entry.idMal)) found.set(Number(entry.id), Number(entry.idMal));
    }
  }
  return found;
}

const FAMILY_FIELDS = "id idMal type title { romaji english native } startDate { year }";
const FAMILY_QUERY = `
  query ($id: Int) {
    Media(id: $id, type: ANIME) {
      ${FAMILY_FIELDS}
      relations { edges { relationType node {
        ${FAMILY_FIELDS}
        relations { edges { relationType node { ${FAMILY_FIELDS} } } }
      } } }
    }
  }
`;
// Left out: ADAPTATION and SOURCE lead to manga, CHARACTER and OTHER to crossovers.
const FAMILY_RELATIONS = new Set(["PREQUEL", "SEQUEL", "PARENT", "SIDE_STORY", "ALTERNATIVE", "SPIN_OFF", "SUMMARY", "COMPILATION", "CONTAINS"]);

export interface AniListFamilyMember {
  aniListId: number;
  malId: number | null;
  title: string;
  /** Every title AniList has for it. */
  names: string[];
  year: number | null;
}

function relatedNodes(media: Record<string, unknown>): Record<string, unknown>[] {
  const edges = isRecord(media.relations) && Array.isArray(media.relations.edges) ? media.relations.edges : [];
  return edges.flatMap((edge) =>
    isRecord(edge) && FAMILY_RELATIONS.has(String(edge.relationType)) && isRecord(edge.node) && edge.node.type === "ANIME" ? [edge.node] : [],
  );
}

/** The show itself, then the seasons, OVAs and films related to it, nearest first; empty when AniList lacks it. */
export async function fetchAnimeFamily(aniListId: number): Promise<AniListFamilyMember[]> {
  return requestAniList(FAMILY_QUERY, { id: aniListId }, (data) => {
    if (!isRecord(data?.Media)) return [];
    const near = relatedNodes(data.Media);
    const family = new Map<number, AniListFamilyMember>();
    for (const media of [data.Media, ...near, ...near.flatMap(relatedNodes)]) {
      if (typeof media.id !== "number" || family.has(media.id)) continue;
      const titles = isRecord(media.title) ? media.title : {};
      const names = [titles.romaji, titles.english, titles.native].filter((name): name is string => typeof name === "string" && name !== "");
      const title = typeof titles.romaji === "string" ? titles.romaji : "";
      const year = isRecord(media.startDate) && typeof media.startDate.year === "number" ? media.startDate.year : null;
      family.set(media.id, { aniListId: media.id, malId: typeof media.idMal === "number" ? media.idMal : null, title, names, year });
    }
    return [...family.values()];
  }, true);
}

export const ANILIST_RELATIONS_BATCH = 50;
const RELATIONS_QUERY = `
  query ($ids: [Int], $perPage: Int) {
    Page(perPage: $perPage) {
      media(id_in: $ids, type: ANIME) { id relations { edges { relationType node { id type } } } }
    }
  }
`;

/** The seasons, films and spin-offs directly related to each show, by AniList id; at most ANILIST_RELATIONS_BATCH shows. */
export async function fetchRelatedAnime(aniListIds: number[]): Promise<Map<number, number[]>> {
  return requestAniList(RELATIONS_QUERY, { ids: aniListIds, perPage: ANILIST_RELATIONS_BATCH }, (data) => {
    if (!isRecord(data?.Page) || !Array.isArray(data.Page.media)) throw new ProviderUnavailableError("AniList");
    const media = data.Page.media.filter(isRecord).filter((entry) => typeof entry.id === "number");
    return new Map(media.map((entry) => [entry.id as number, relatedNodes(entry).flatMap((node) => (typeof node.id === "number" ? [node.id] : []))]));
  });
}
