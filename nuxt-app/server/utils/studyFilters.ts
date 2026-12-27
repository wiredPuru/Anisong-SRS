import { and, gte, like, lte, inArray, isNotNull, not, or, sql, type SQL } from "drizzle-orm";
import { ANIME_SEASONS, type AnimeSeason } from "../lib/anilist.ts";
import { anime, song } from "../db/schema.ts";
import { effectiveThemeTypes } from "./themeMix.ts";

export const THEME_TYPES = ["OP", "ED", "IN"] as const;
export type ThemeType = (typeof THEME_TYPES)[number];

export const ANIME_FORMATS = ["TV", "TV_SHORT", "MOVIE", "SPECIAL", "OVA", "ONA", "MUSIC"] as const;

export const DEFAULT_TAG_MIN_RANK = 60;
const MAX_LIST_LENGTH = 50;
const MAX_NAME_LENGTH = 100;
// A Completed list is matched against the library before it is stored, so this
// bounds the library, not the user's list.
const MAX_LIST_ANIME = 5000;

export const LIST_SITES = ["anilist", "mal"] as const;
export type ListSite = (typeof LIST_SITES)[number];

export type ThemeMixWeights = Record<ThemeType, number>;

export interface StudyListSource {
  site: ListSite;
  username: string;
  fetchedAt: string;
}

// Load-bearing: the client keeps a hand-written copy in app/utils/studyFilters.ts
// (same field order), and 76c adds a list field.
export interface StudyFilters {
  yearMin: number | null;
  yearMax: number | null;
  // Feature 78. Applied on top of the year range, not instead of it.
  seasons: AnimeSeason[];
  scoreMin: number | null;
  scoreMax: number | null;
  formats: string[];
  // Any-of: a show matches when one picked studio animated it.
  studios: string[];
  themeTypes: ThemeType[];
  // Feature 103: relative weights (0-100) for how often each type is served.
  themeMix: ThemeMixWeights | null;
  genresInclude: string[];
  genresExclude: string[];
  tagsInclude: string[];
  tagsExclude: string[];
  tagMinRank: number;
  // Feature 76c. Set together: the ids are what the query filters on, the
  // source is only for showing and refreshing the list in the popup.
  listAniListIds: number[] | null;
  listSource: StudyListSource | null;
}

export const EMPTY_STUDY_FILTERS: StudyFilters = {
  yearMin: null, yearMax: null, seasons: [], scoreMin: null, scoreMax: null, formats: [], studios: [],
  themeTypes: [], themeMix: null, genresInclude: [], genresExclude: [], tagsInclude: [], tagsExclude: [],
  tagMinRank: DEFAULT_TAG_MIN_RANK, listAniListIds: null, listSource: null,
};

type Parsed<T> = { value: T } | { error: string };

function parseBound(raw: unknown, name: string, min: number, max: number): Parsed<number | null> {
  if (raw == null) return { value: null };
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw < min || raw > max) {
    return { error: `${name} must be a whole number from ${min} to ${max}` };
  }
  return { value: raw };
}

function parseNames(raw: unknown, name: string, allowed?: readonly string[]): Parsed<string[]> {
  if (raw == null) return { value: [] };
  if (!Array.isArray(raw) || raw.length > MAX_LIST_LENGTH) {
    return { error: `${name} must be a list of at most ${MAX_LIST_LENGTH} entries` };
  }
  for (const entry of raw) {
    if (typeof entry !== "string" || !entry.trim() || entry.length > MAX_NAME_LENGTH) {
      return { error: `${name} entries must be non-empty text of at most ${MAX_NAME_LENGTH} characters` };
    }
    if (allowed && !allowed.includes(entry)) return { error: `${name} has an unknown value: ${entry}` };
  }
  return { value: [...new Set(raw as string[])] };
}

function parseListIds(raw: unknown): Parsed<number[] | null> {
  if (raw == null) return { value: null };
  if (!Array.isArray(raw) || raw.length > MAX_LIST_ANIME || !raw.every((id) => Number.isSafeInteger(id) && id > 0)) {
    return { error: `listAniListIds must be a list of at most ${MAX_LIST_ANIME} AniList ids` };
  }
  return { value: [...new Set(raw as number[])] };
}

function parseListSource(raw: unknown): Parsed<StudyListSource | null> {
  if (raw == null) return { value: null };
  const source = raw as Record<string, unknown>;
  if (typeof raw !== "object" || Array.isArray(raw) || !LIST_SITES.includes(source.site as ListSite) ||
    typeof source.username !== "string" || !source.username.trim() || source.username.length > MAX_NAME_LENGTH ||
    typeof source.fetchedAt !== "string" || source.fetchedAt.length > MAX_NAME_LENGTH) {
    return { error: "listSource must name an AniList or MyAnimeList username" };
  }
  return { value: { site: source.site as ListSite, username: source.username.trim(), fetchedAt: source.fetchedAt } };
}

function parseThemeMix(raw: unknown): Parsed<ThemeMixWeights | null> {
  if (raw == null) return { value: null };
  const mix = raw as Record<string, unknown>;
  const valid = typeof raw === "object" && !Array.isArray(raw)
    && THEME_TYPES.every((type) => typeof mix[type] === "number" && Number.isInteger(mix[type]) && (mix[type] as number) >= 0 && (mix[type] as number) <= 100);
  if (!valid) return { error: "themeMix must give OP, ED and IN a whole number from 0 to 100" };
  const weights = { OP: mix.OP, ED: mix.ED, IN: mix.IN } as ThemeMixWeights;
  if (THEME_TYPES.every((type) => weights[type] === 0)) return { error: "themeMix needs at least one type above 0" };
  return { value: weights };
}

function isEmpty(filters: StudyFilters): boolean {
  if (filters.listAniListIds !== null || filters.themeMix !== null) return false;
  return [filters.yearMin, filters.yearMax, filters.scoreMin, filters.scoreMax].every((bound) => bound === null)
    && [filters.seasons, filters.formats, filters.studios, filters.themeTypes, filters.genresInclude, filters.genresExclude, filters.tagsInclude, filters.tagsExclude]
      .every((list) => list.length === 0);
}

// Missing fields take their defaults so an older stored filter set still
// parses; a present field of the wrong shape is an error, never ignored.
export function parseStudyFilters(raw: unknown): { filters: StudyFilters | null } | { error: string } {
  if (raw === undefined || raw === "") return { filters: null };
  if (typeof raw !== "string") return { error: "filters must be a JSON string" };
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    return { error: "filters is not valid JSON" };
  }
  if (typeof input !== "object" || input === null || Array.isArray(input)) return { error: "filters must be a JSON object" };
  const body = input as Record<string, unknown>;

  const fields = {
    yearMin: parseBound(body.yearMin, "yearMin", 1900, 2100),
    yearMax: parseBound(body.yearMax, "yearMax", 1900, 2100),
    seasons: parseNames(body.seasons, "seasons", ANIME_SEASONS),
    scoreMin: parseBound(body.scoreMin, "scoreMin", 0, 100),
    scoreMax: parseBound(body.scoreMax, "scoreMax", 0, 100),
    formats: parseNames(body.formats, "formats", ANIME_FORMATS),
    studios: parseNames(body.studios, "studios"),
    themeTypes: parseNames(body.themeTypes, "themeTypes", THEME_TYPES),
    themeMix: parseThemeMix(body.themeMix),
    genresInclude: parseNames(body.genresInclude, "genresInclude"),
    genresExclude: parseNames(body.genresExclude, "genresExclude"),
    tagsInclude: parseNames(body.tagsInclude, "tagsInclude"),
    tagsExclude: parseNames(body.tagsExclude, "tagsExclude"),
    tagMinRank: body.tagMinRank == null ? { value: DEFAULT_TAG_MIN_RANK } : parseBound(body.tagMinRank, "tagMinRank", 0, 100),
    listAniListIds: parseListIds(body.listAniListIds),
    listSource: parseListSource(body.listSource),
  };
  for (const field of Object.values(fields)) {
    if ("error" in field) return { error: field.error };
  }
  const filters = Object.fromEntries(
    Object.entries(fields).map(([key, field]) => [key, (field as { value: unknown }).value]),
  ) as unknown as StudyFilters;

  if ((filters.listAniListIds === null) !== (filters.listSource === null)) {
    return { error: "listAniListIds and listSource must be set together" };
  }
  if (filters.yearMin !== null && filters.yearMax !== null && filters.yearMin > filters.yearMax) {
    return { error: "yearMin must not be after yearMax" };
  }
  if (filters.scoreMin !== null && filters.scoreMax !== null && filters.scoreMin > filters.scoreMax) {
    return { error: "scoreMin must not be above scoreMax" };
  }
  return { filters: isEmpty(filters) ? null : filters };
}

function hasGenre(name: string): SQL {
  return sql`exists (select 1 from json_each(${anime.genres}) where json_each.value = ${name})`;
}

function hasStudio(name: string): SQL {
  return sql`exists (select 1 from json_each(${anime.studios}) where json_each.value = ${name})`;
}

function hasTag(name: string, minRank: number): SQL {
  return sql`exists (select 1 from json_each(${anime.tags}) where json_extract(json_each.value, '$.name') = ${name} and json_extract(json_each.value, '$.rank') >= ${minRank})`;
}

// Reads anime and song columns directly, so it only works inside a query that
// already joins both (every due query does). An active year, score, or format
// filter drops an anime whose value is unknown: it cannot be shown to match.
// A season filter does the same for anime AniList gives no season, and a
// studio filter for anime with no studio recorded.
export function studyFilterCondition(filters: StudyFilters | null): SQL | undefined {
  if (!filters) return undefined;
  const conditions: (SQL | undefined)[] = [];
  if (filters.yearMin !== null || filters.yearMax !== null) conditions.push(isNotNull(anime.year));
  if (filters.yearMin !== null) conditions.push(gte(anime.year, filters.yearMin));
  if (filters.yearMax !== null) conditions.push(lte(anime.year, filters.yearMax));
  if (filters.seasons.length) conditions.push(inArray(anime.season, filters.seasons));
  if (filters.scoreMin !== null || filters.scoreMax !== null) conditions.push(isNotNull(anime.averageScore));
  if (filters.scoreMin !== null) conditions.push(gte(anime.averageScore, filters.scoreMin));
  if (filters.scoreMax !== null) conditions.push(lte(anime.averageScore, filters.scoreMax));
  if (filters.formats.length) conditions.push(inArray(anime.format, filters.formats));
  if (filters.studios.length) conditions.push(or(...filters.studios.map(hasStudio)));
  const themeTypes = effectiveThemeTypes(filters.themeTypes, filters.themeMix);
  if (themeTypes.length) conditions.push(or(...themeTypes.map((type) => like(song.themeSlot, `${type}%`))));
  conditions.push(...filters.genresInclude.map(hasGenre));
  conditions.push(...filters.genresExclude.map((genre) => not(hasGenre(genre))));
  conditions.push(...filters.tagsInclude.map((tag) => hasTag(tag, filters.tagMinRank)));
  conditions.push(...filters.tagsExclude.map((tag) => not(hasTag(tag, filters.tagMinRank))));
  // An empty list is a real answer (none of the user's anime are in the
  // library), so it matches nothing rather than switching the filter off.
  if (filters.listAniListIds !== null) {
    conditions.push(filters.listAniListIds.length ? inArray(anime.aniListId, filters.listAniListIds) : sql`0 = 1`);
  }
  return and(...conditions);
}
