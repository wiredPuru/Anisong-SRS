import type { BrowseFilters } from "../utils/anilistBrowseBody.ts";
import { DAY_MS } from "../utils/apiCache.ts";
import { ANIME_SEASONS, requestAniList, type AnimeSeason } from "./anilist.ts";
import { buildBrowseVariables } from "./anilistBrowse.ts";
import { isRecord, ProviderUnavailableError } from "./graphql.ts";

export interface CatalogShow {
  aniListId: number;
  malId: number | null;
  popularity: number;
  year: number | null;
  season: AnimeSeason | null;
  format: string | null;
  averageScore: number | null;
  genres: string[];
  tags: { name: string; rank: number }[];
}

/** Inclusive popularity limits; null is open. */
export interface PopularityBounds {
  min: number | null;
  max: number | null;
}

/** Shows the filters narrow to, by either id; null leaves that id open. */
export interface ShowIds {
  aniListIds: number[] | null;
  malIds: number[] | null;
}

export interface ShowPage {
  shows: CatalogShow[];
  hasNextPage: boolean;
}

const QUERY = `
  query (
    $page: Int, $perPage: Int, $sort: [MediaSort], $isAdult: Boolean, $season: MediaSeason,
    $startDateGreater: FuzzyDateInt, $startDateLesser: FuzzyDateInt,
    $scoreGreater: Int, $scoreLesser: Int, $formatIn: [MediaFormat],
    $genreIn: [String], $genreNotIn: [String], $tagIn: [String], $tagNotIn: [String], $minimumTagRank: Int,
    $popularityGreater: Int, $popularityLesser: Int, $idIn: [Int], $idMalIn: [Int]
  ) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(
        type: ANIME, sort: $sort, isAdult: $isAdult, season: $season,
        startDate_greater: $startDateGreater, startDate_lesser: $startDateLesser,
        averageScore_greater: $scoreGreater, averageScore_lesser: $scoreLesser, format_in: $formatIn,
        genre_in: $genreIn, genre_not_in: $genreNotIn, tag_in: $tagIn, tag_not_in: $tagNotIn,
        minimumTagRank: $minimumTagRank,
        popularity_greater: $popularityGreater, popularity_lesser: $popularityLesser,
        id_in: $idIn, idMal_in: $idMalIn
      ) {
        id
        idMal
        popularity
        season
        seasonYear
        startDate { year }
        format
        averageScore
        genres
        tags { name rank }
      }
    }
  }
`;

const numberOrNull = (value: unknown) => (typeof value === "number" ? value : null);

function toCatalogShow(media: unknown): CatalogShow | null {
  if (!isRecord(media) || typeof media.id !== "number") return null;
  const startYear = isRecord(media.startDate) ? numberOrNull(media.startDate.year) : null;
  return {
    aniListId: media.id,
    malId: numberOrNull(media.idMal),
    popularity: numberOrNull(media.popularity) ?? 0,
    year: numberOrNull(media.seasonYear) ?? startYear,
    season: ANIME_SEASONS.find((known) => known === media.season) ?? null,
    format: typeof media.format === "string" ? media.format : null,
    averageScore: numberOrNull(media.averageScore),
    genres: Array.isArray(media.genres) ? media.genres.filter((genre): genre is string => typeof genre === "string") : [],
    tags: Array.isArray(media.tags)
      ? media.tags.flatMap((tag) => (isRecord(tag) && typeof tag.name === "string" && typeof tag.rank === "number" ? [{ name: tag.name, rank: tag.rank }] : []))
      : [],
  };
}

export function parseShowPage(data: Record<string, unknown> | null): ShowPage {
  const page = data?.Page;
  if (!isRecord(page) || !Array.isArray(page.media) || !isRecord(page.pageInfo)) throw new ProviderUnavailableError("AniList");
  return {
    shows: page.media.map(toCatalogShow).filter((show): show is CatalogShow => show !== null),
    hasNextPage: page.pageInfo.hasNextPage === true,
  };
}

/** One page of AniList shows matching the filters inside a popularity band and the allowed ids. */
export async function fetchShowPage(filters: BrowseFilters, bounds: PopularityBounds, page: number, ids: ShowIds): Promise<ShowPage> {
  if (ids.aniListIds?.length === 0 || ids.malIds?.length === 0) return { shows: [], hasNextPage: false };
  // AniList takes one season per query; several are checked show by show instead.
  const season = filters.seasons.length === 1 ? filters.seasons[0]! : null;
  const variables = buildBrowseVariables(filters, page, season);
  if (bounds.min !== null) variables.popularityGreater = bounds.min - 1;
  if (bounds.max !== null) variables.popularityLesser = bounds.max + 1;
  if (ids.aniListIds) variables.idIn = ids.aniListIds;
  if (ids.malIds) variables.idMalIn = ids.malIds;
  return requestAniList(QUERY, variables, parseShowPage, false, DAY_MS);
}
