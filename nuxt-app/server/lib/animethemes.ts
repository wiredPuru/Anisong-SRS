import { animethemesVideoSlug } from "../utils/animethemesLinks.ts";
import { isRecord, postGraphQL, ProviderUnavailableError } from "./graphql.ts";
import { apiResponseCache, DAY_MS } from "../utils/apiCache.ts";
import { assertOnline } from "../utils/networkMode.ts";
import type { SeriesShow } from "../utils/partyThemeHistory.ts";

const ANIMETHEMES_ENDPOINT = "https://graphql.animethemes.moe";
const SHOWS_PER_REQUEST = 25;

export interface AnimeThemeLookup {
  animethemesThemeId: number;
  themeSlot: string;
  songTitle: string | null;
  songTitleNative: string | null;
  artistName: string | null;
  videoUrl: string | null;
  audioUrl: string | null;
  animethemesVideoSlug: string | null;
}

export interface AnimeThemesResult {
  animethemesId: number;
  animethemesSlug: string | null;
  themes: AnimeThemeLookup[];
}

interface RawSongTitle {
  romaji: string | null;
  native: string | null;
}

interface RawArtistName {
  main: string;
  native: string | null;
}

interface RawStaff {
  role?: unknown;
  artist: { name: RawArtistName };
}

interface RawVideoNode {
  link: string;
  audio: { link: string } | null;
  tags?: unknown;
}

interface RawAnimeTheme {
  id: number;
  slug: string;
  type?: unknown;
  sequence?: unknown;
  group?: unknown;
  song: {
    title: RawSongTitle;
    staff: RawStaff[];
  } | null;
  entries: {
    version?: unknown;
    videos: { nodes: RawVideoNode[] };
  }[];
}

interface RawAnime {
  id: number;
  slug?: unknown;
  themes: RawAnimeTheme[];
}

const nodesOf = (value: unknown): unknown[] => (isRecord(value) && Array.isArray(value.nodes) ? value.nodes : []);

// AnimeThemes lists insert songs too, all under the one slot "IN". Inserts come
// from AnisongDB here, which can tell them apart.
const isOpOrEd = (theme: unknown) => !isRecord(theme) || theme.type !== "IN";

const performersOf = (staff: unknown): RawStaff[] =>
  Array.isArray(staff) ? (staff as RawStaff[]).filter((credit) => credit?.role === "Performance") : [];

// Every site a show is listed on comes back together.
function aniListLinks(resources: unknown): unknown[] {
  return nodesOf(resources).flatMap((node) => (isRecord(node) && node.site === "ANILIST" ? [node.externalId] : []));
}

async function requestAnimeThemes<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  assertOnline();
  return await apiResponseCache.through("animethemes", { query, variables }, 3 * DAY_MS, () =>
    postGraphQL(ANIMETHEMES_ENDPOINT, "AnimeThemes", query, variables),
  ) as T;
}

const FIND_BY_ANILIST_QUERY = `
  query ($anilistId: [Int!]) {
    filterAnimeByExternalSite(site: ANILIST, id: $anilistId) {
      id
      slug
      resources { nodes { externalId site } }
      themes {
        id
        slug
        type
        sequence
        group { slug }
        song {
          title { romaji native }
          staff { role artist { name { main native } } }
        }
        entries {
          version
          videos {
            nodes {
              link
              tags
              audio { link }
            }
          }
        }
      }
    }
  }
`;

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function optionalInt(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) ? value : null;
}

// Names the page for the same entry and video the card's clip comes from. No
// video means no page, so the link falls back to the show.
function themeVideoSlug(theme: RawAnimeTheme): string | null {
  const entry = theme.entries?.[0];
  const video = entry?.videos?.nodes?.[0];
  if (!video) return null;
  return animethemesVideoSlug({
    type: optionalString(theme.type),
    sequence: optionalInt(theme.sequence),
    groupSlug: isRecord(theme.group) ? optionalString(theme.group.slug) : null,
    entryVersion: optionalInt(entry.version),
    videoTags: optionalString(video.tags),
  });
}

function themeClip(theme: RawAnimeTheme): { videoUrl: string | null; audioUrl: string | null } {
  const video = theme.entries?.[0]?.videos?.nodes?.[0];
  return { videoUrl: video?.link ?? null, audioUrl: video?.audio?.link ?? null };
}

function toThemeLookup(theme: RawAnimeTheme): AnimeThemeLookup | null {
  const songTitle = theme.song?.title.romaji ?? theme.song?.title.native ?? null;
  if (!songTitle) {
    return null;
  }

  const songTitleNative = theme.song?.title.native ?? null;
  const artistName = performersOf(theme.song?.staff)[0]?.artist.name.main ?? null;

  return {
    animethemesThemeId: theme.id,
    themeSlot: theme.slug,
    songTitle,
    songTitleNative,
    artistName,
    ...themeClip(theme),
    animethemesVideoSlug: themeVideoSlug(theme),
  };
}

const THEME_VERSIONS_QUERY = `
  query ($anilistId: [Int!]) {
    filterAnimeByExternalSite(site: ANILIST, id: $anilistId) {
      title { romaji english }
      themes {
        id
        slug
        type
        song {
          title { romaji native }
          staff { role artist { name { main } } }
        }
        entries {
          version
          videos { nodes { link audio { link } } }
        }
      }
    }
  }
`;

/** One version (v1, v2, ...) of a theme, with its own clip. */
export interface AnimeThemeVersion {
  animethemesThemeId: number;
  themeSlot: string;
  titles: (string | null)[];
  artistName: string | null;
  version: number;
  videoUrl: string | null;
  audioUrl: string | null;
}

/** Every version of every theme of a show; null when AnimeThemes does not have the show. */
export async function fetchThemeVersionsByAniListId(
  aniListId: number,
): Promise<{ titleRomaji: string | null; titleEnglish: string | null; themes: AnimeThemeVersion[] } | null> {
  const data = await requestAnimeThemes<{ filterAnimeByExternalSite: (RawAnime & { title?: unknown })[] }>(THEME_VERSIONS_QUERY, { anilistId: [aniListId] });
  if (!Array.isArray(data.filterAnimeByExternalSite)) throw new ProviderUnavailableError("AnimeThemes");
  const match = data.filterAnimeByExternalSite[0];
  if (!match) return null;
  const title = isRecord(match.title) ? match.title : {};
  return {
    titleRomaji: optionalString(title.romaji),
    titleEnglish: optionalString(title.english),
    themes: match.themes.filter(isOpOrEd).flatMap((theme) =>
      theme.entries.map((entry, i) => {
        const video = entry.videos.nodes[0];
        return {
          animethemesThemeId: theme.id,
          themeSlot: theme.slug,
          titles: [theme.song?.title.romaji ?? null, theme.song?.title.native ?? null],
          artistName: creditLine(theme.song?.staff) || null,
          version: optionalInt(entry.version) ?? i + 1,
          videoUrl: video?.link ?? null,
          audioUrl: video?.audio?.link ?? null,
        };
      }),
    ),
  };
}

export interface AnimeThemeTitles {
  animethemesId: number;
  animethemesSlug: string | null;
  themes: {
    animethemesThemeId: number;
    songTitle: string;
    animethemesVideoSlug: string | null;
    videoUrl: string | null;
    audioUrl: string | null;
  }[];
}

// Just enough of each anime to say which songs AnimeThemes has, plus the slug
// parts for linking them and the clip each one plays: no artists, which is what
// lets one request cover dozens of anime in about the time a single full lookup
// takes (the clip links added about 0.1s for 40 anime).
const TITLES_BY_ANILIST_QUERY = `
  query ($anilistId: [Int!]) {
    filterAnimeByExternalSite(site: ANILIST, id: $anilistId) {
      id
      slug
      resources { nodes { externalId site } }
      themes {
        id
        type
        sequence
        group { slug }
        song { title { romaji native } }
        entries {
          version
          videos { nodes { tags link audio { link } } }
        }
      }
    }
  }
`;

// An id AnimeThemes has no entry for is simply absent from the result.
export async function fetchThemeTitlesByAniListIds(aniListIds: number[]): Promise<Map<number, AnimeThemeTitles>> {
  const wanted = new Set(aniListIds);
  const data = await requestAnimeThemes<{ filterAnimeByExternalSite: unknown }>(TITLES_BY_ANILIST_QUERY, { anilistId: aniListIds });
  if (!Array.isArray(data.filterAnimeByExternalSite)) throw new ProviderUnavailableError("AnimeThemes");

  const found = new Map<number, AnimeThemeTitles>();
  for (const record of data.filterAnimeByExternalSite) {
    if (!isRecord(record) || !isPositiveId(record.id) || !isRecord(record.resources) ||
      !Array.isArray(record.resources.nodes) || !Array.isArray(record.themes)) continue;

    const themes = (record.themes as RawAnimeTheme[]).filter(isOpOrEd).flatMap((theme) => {
      const songTitle = theme.song?.title.romaji ?? theme.song?.title.native ?? null;
      return songTitle ? [{ animethemesThemeId: theme.id, songTitle, animethemesVideoSlug: themeVideoSlug(theme), ...themeClip(theme) }] : [];
    });
    const animethemesSlug = optionalString(record.slug);

    for (const externalId of aniListLinks(record.resources)) {
      if (isPositiveId(externalId) && wanted.has(externalId)) {
        found.set(externalId, { animethemesId: record.id, animethemesSlug, themes });
      }
    }
  }
  return found;
}

const SERIES_THEME_FIELDS = `
  id
  title { romaji }
  year
  resources { nodes { externalId site } }
  themes {
    slug
    type
    song {
      title { romaji native }
      staff { role artist { name { main } } }
    }
    entries { version episodes }
  }
`;
const SERIES_BY_ANILIST_QUERY = `
  query ($anilistId: [Int!]) {
    filterAnimeByExternalSite(site: ANILIST, id: $anilistId) {
      ${SERIES_THEME_FIELDS}
      series { nodes { anime { nodes { ${SERIES_THEME_FIELDS} } } } }
    }
  }
`;

/** AnimeThemes credits a group once per member singing in it, so each name is kept once. */
function creditLine(staff: unknown): string {
  return [...new Set(performersOf(staff).map((credit) => credit.artist?.name?.main).filter(Boolean))].join(", ");
}

function toSeriesShow(raw: Record<string, unknown>): SeriesShow {
  const themes = Array.isArray(raw.themes) ? raw.themes.filter(isRecord).filter(isOpOrEd) : [];
  return {
    aniListIds: aniListLinks(raw.resources).filter(isPositiveId),
    title: (isRecord(raw.title) ? optionalString(raw.title.romaji) : null) ?? "",
    year: optionalInt(raw.year),
    themes: themes.flatMap((theme) => {
      const slot = optionalString(theme.slug);
      const song = isRecord(theme.song) ? theme.song : null;
      const title = song && isRecord(song.title) ? song.title : null;
      const titles = [optionalString(title?.romaji), optionalString(title?.native)].filter((value) => value !== null);
      if (!slot || !titles.length) return [];
      const entries = Array.isArray(theme.entries) ? theme.entries.filter(isRecord) : [];
      return [{
        slot,
        titles,
        artist: creditLine(song?.staff),
        versions: entries.map((entry) => ({ version: optionalInt(entry.version), episodes: optionalString(entry.episodes) })),
      }];
    }),
  };
}

/** The shows and every other season and film AnimeThemes groups with them, each with its themes; empty when it has none of them. */
export async function fetchSeriesThemesByAniListIds(aniListIds: number[]): Promise<SeriesShow[]> {
  const data = await requestAnimeThemes<{ filterAnimeByExternalSite: unknown }>(SERIES_BY_ANILIST_QUERY, { anilistId: aniListIds });
  if (!Array.isArray(data.filterAnimeByExternalSite)) throw new ProviderUnavailableError("AnimeThemes");
  const shows = new Map<unknown, SeriesShow>();
  for (const found of data.filterAnimeByExternalSite.filter(isRecord)) {
    const related = nodesOf(found.series).flatMap((series) => (isRecord(series) ? nodesOf(series.anime) : []));
    for (const raw of [found, ...related]) if (isRecord(raw) && !shows.has(raw.id)) shows.set(raw.id, toSeriesShow(raw));
  }
  return [...shows.values()];
}

export interface AnimeThemesArtistCandidate {
  id: number;
  name: string;
  slug: string;
}

interface RawArtistCandidate {
  id: number;
  name: { main: string };
  slug: string;
}

const ARTIST_SEARCH_QUERY = `
  query ($search: String!, $first: Int!) {
    search(search: $search, first: $first, page: 1) {
      artists {
        data {
          id
          name { main }
          slug
        }
      }
    }
  }
`;

export async function searchArtistsOnAnimeThemes(query: string): Promise<AnimeThemesArtistCandidate[]> {
  const data = await requestAnimeThemes<{ search: { artists: { data: RawArtistCandidate[] } } }>(ARTIST_SEARCH_QUERY, { search: query, first: 10 });

  return data.search.artists.data.map((artist) => ({
    id: artist.id,
    name: artist.name.main,
    slug: artist.slug,
  }));
}

export interface ArtistThemeEntry {
  animethemesThemeId: number;
  themeSlot: string;
  songTitle: string | null;
  songTitleNative: string | null;
  animeAniListId: number;
  animeAnimethemesId: number;
  animeTitleRomaji: string;
  videoUrl: string | null;
  audioUrl: string | null;
}

export interface ArtistThemesResult {
  artistName: string;
  entries: ArtistThemeEntry[];
}

interface RawArtistThemesAnime {
  id: number;
  title: { romaji: string };
  resources: { nodes: { externalId: number | null; site: string }[] };
}

interface RawArtistThemesTheme {
  id: number;
  slug: string;
  type?: unknown;
  anime: RawArtistThemesAnime;
  entries: {
    videos: { nodes: RawVideoNode[] };
  }[];
}

interface RawArtistThemesSong {
  title: RawSongTitle;
  themes: RawArtistThemesTheme[];
}

interface RawArtistThemesCredit {
  role?: unknown;
  song: RawArtistThemesSong;
}

interface RawArtistThemes {
  name: { main: string };
  songStaff: RawArtistThemesCredit[];
}

const ARTIST_THEMES_QUERY = `
  query ($slug: String!) {
    artist(slug: $slug) {
      name { main }
      songStaff {
        role
        song {
          title { romaji native }
          themes {
            id
            slug
            type
            anime {
              id
              title { romaji }
              resources { nodes { externalId site } }
            }
            entries {
              videos {
                nodes {
                  link
                  audio { link }
                }
              }
            }
          }
        }
      }
    }
  }
`;

export async function fetchArtistThemesBySlug(slug: string): Promise<ArtistThemesResult | null> {
  const data = await requestAnimeThemes<{ artist: RawArtistThemes | null }>(ARTIST_THEMES_QUERY, { slug });

  const artist = data.artist;
  if (artist === null) return null;
  if (!artist || !Array.isArray(artist.songStaff)) throw new ProviderUnavailableError("AnimeThemes");

  const entries: ArtistThemeEntry[] = [];
  // A group is credited once per member singing, so its songs repeat.
  const seen = new Set<number>();

  for (const credit of artist.songStaff.filter((staff) => staff.role === "Performance")) {
    for (const theme of credit.song.themes.filter(isOpOrEd)) {
      const aniListId = aniListLinks(theme.anime.resources)[0];
      if (!isPositiveId(aniListId) || seen.has(theme.id)) {
        continue;
      }
      seen.add(theme.id);

      const video = theme.entries[0]?.videos.nodes[0] ?? null;

      entries.push({
        animethemesThemeId: theme.id,
        themeSlot: theme.slug,
        songTitle: credit.song.title.romaji,
        songTitleNative: credit.song.title.native,
        animeAniListId: aniListId,
        animeAnimethemesId: theme.anime.id,
        animeTitleRomaji: theme.anime.title.romaji,
        videoUrl: video?.link ?? null,
        audioUrl: video?.audio?.link ?? null,
      });
    }
  }

  return { artistName: artist.name.main, entries };
}

export interface SongSearchEntry {
  // Stable row identity for the client, provider-prefixed because a result can
  // come from either provider and only AnimeThemes has a theme id.
  resultKey: string;
  animethemesThemeId: number | null;
  themeSlot: string;
  songTitle: string | null;
  songTitleNative: string | null;
  artistName: string | null;
  animeAniListId: number;
  animeAnimethemesId: number | null;
  animeTitleRomaji: string;
  videoUrl: string | null;
  audioUrl: string | null;
}

interface RawSongSearchSong {
  title: RawSongTitle;
  staff: RawStaff[];
  themes: RawArtistThemesTheme[];
}

const SONG_SEARCH_QUERY = `
  query ($search: String!, $first: Int!) {
    search(search: $search, first: $first, page: 1) {
      songs {
        data {
          title { romaji native }
          staff { role artist { name { main native } } }
          themes {
            id
            slug
            type
            anime {
              id
              title { romaji }
              resources { nodes { externalId site } }
            }
            entries { videos { nodes { link audio { link } } } }
          }
        }
      }
    }
  }
`;

export async function searchSongsOnAnimeThemes(query: string): Promise<SongSearchEntry[]> {
  const data = await requestAnimeThemes<{ search: { songs: { data: RawSongSearchSong[] } } }>(SONG_SEARCH_QUERY, { search: query, first: 10 });

  const entries: SongSearchEntry[] = [];

  for (const songResult of data.search.songs.data) {
    const artistName = performersOf(songResult.staff)[0]?.artist.name.main ?? null;

    for (const theme of songResult.themes.filter(isOpOrEd)) {
      const aniListId = aniListLinks(theme.anime.resources)[0];
      if (!isPositiveId(aniListId)) {
        continue;
      }

      const video = theme.entries[0]?.videos.nodes[0] ?? null;

      entries.push({
        resultKey: `at:${theme.id}`,
        animethemesThemeId: theme.id,
        themeSlot: theme.slug,
        songTitle: songResult.title.romaji,
        songTitleNative: songResult.title.native,
        artistName,
        animeAniListId: aniListId,
        animeAnimethemesId: theme.anime.id,
        animeTitleRomaji: theme.anime.title.romaji,
        videoUrl: video?.link ?? null,
        audioUrl: video?.audio?.link ?? null,
      });
    }
  }

  return entries;
}

/** Looks many shows' openings and endings up together and keeps them for the lookup below. */
export async function rememberAnimeThemes(aniListIds: number[]): Promise<void> {
  const keyOf = (aniListId: number) => ({ query: FIND_BY_ANILIST_QUERY, variables: { anilistId: [aniListId] } });
  const wanted = [...new Set(aniListIds)].filter((id) => !apiResponseCache.isFresh("animethemes", keyOf(id)));
  for (let start = 0; start < wanted.length; start += SHOWS_PER_REQUEST) {
    const batch = wanted.slice(start, start + SHOWS_PER_REQUEST);
    assertOnline();
    const data = await postGraphQL(ANIMETHEMES_ENDPOINT, "AnimeThemes", FIND_BY_ANILIST_QUERY, { anilistId: batch });
    const shows = data?.filterAnimeByExternalSite;
    if (!Array.isArray(shows)) throw new ProviderUnavailableError("AnimeThemes");
    for (const id of batch) {
      const own = shows.filter((show) => isRecord(show) && aniListLinks(show.resources).includes(id));
      apiResponseCache.remember("animethemes", keyOf(id), 3 * DAY_MS, { filterAnimeByExternalSite: own });
    }
  }
}

export async function fetchAnimeThemesByAniListId(aniListId: number): Promise<AnimeThemesResult | null> {
  const data = await requestAnimeThemes<{ filterAnimeByExternalSite: RawAnime[] }>(FIND_BY_ANILIST_QUERY, { anilistId: [aniListId] });

  if (!Array.isArray(data.filterAnimeByExternalSite)) throw new ProviderUnavailableError("AnimeThemes");
  const match = data.filterAnimeByExternalSite[0];
  if (!match) {
    return null;
  }

  const themes = match.themes
    .filter(isOpOrEd)
    .map(toThemeLookup)
    .filter((theme): theme is AnimeThemeLookup => theme !== null);

  return { animethemesId: match.id, animethemesSlug: optionalString(match.slug), themes };
}

export interface AnimeThemesMetadata {
  aniListId: number;
  animethemesId: number;
  titleRomaji: string;
  titleEnglish: string | null;
  titleNative: string | null;
}

function isPositiveId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

const METADATA_FIELDS = `
  id
  title { romaji english native }
  resources { nodes { externalId site } }
`;

function mapMetadata(value: unknown): AnimeThemesMetadata | null {
  if (!isRecord(value) || !isPositiveId(value.id) || !isRecord(value.title) ||
    !isRecord(value.resources) || !Array.isArray(value.resources.nodes)) return null;
  const aniListId = aniListLinks(value.resources)[0];
  if (!isPositiveId(aniListId)) return null;
  const title = value.title;
  const romaji = [title.romaji, title.english, title.native].find((text) => typeof text === "string" && text.trim());
  if (typeof romaji !== "string") return null;
  return {
    aniListId,
    animethemesId: value.id,
    titleRomaji: romaji,
    titleEnglish: typeof title.english === "string" && title.english.trim() ? title.english : null,
    titleNative: typeof title.native === "string" && title.native.trim() ? title.native : null,
  };
}

function distinctMetadata(records: unknown[]): AnimeThemesMetadata[] {
  const mapped = records.map(mapMetadata).filter((anime): anime is AnimeThemesMetadata => anime !== null);
  const conflicts = new Set(mapped.filter((anime) => mapped.some((other) =>
    other.aniListId === anime.aniListId && other.animethemesId !== anime.animethemesId)).map((anime) => anime.aniListId));
  return [...new Map(mapped.filter((anime) => !conflicts.has(anime.aniListId)).map((anime) => [anime.aniListId, anime])).values()];
}

export async function searchAnimeOnAnimeThemes(search: string): Promise<AnimeThemesMetadata[]> {
  const data = await requestAnimeThemes<Record<string, unknown>>(`
    query ($search: String!, $first: Int!) {
      search(search: $search, first: $first, page: 1) { anime { data { ${METADATA_FIELDS} } } }
    }
  `, { search, first: 10 });
  const found = isRecord(data.search) ? data.search.anime : null;
  if (!isRecord(found) || !Array.isArray(found.data)) throw new ProviderUnavailableError("AnimeThemes");
  return distinctMetadata(found.data).slice(0, 10);
}

export async function fetchAnimeMetadataFromAnimeThemes(id: number, site: "ANILIST" | "MAL"): Promise<AnimeThemesMetadata | null> {
  const data = await requestAnimeThemes<Record<string, unknown>>(`
    query ($id: [Int!]) {
      filterAnimeByExternalSite(site: ${site}, id: $id) { ${METADATA_FIELDS} }
    }
  `, { id: [id] });
  const records = data.filterAnimeByExternalSite;
  if (!Array.isArray(records)) throw new ProviderUnavailableError("AnimeThemes");
  if (!records.length) return null;
  const mapped = records.map(mapMetadata);
  if (mapped.some((anime) => anime === null)) return null;
  const distinct = distinctMetadata(records);
  if (distinct.length !== 1 || (site === "ANILIST" && distinct[0]!.aniListId !== id)) {
    throw new ProviderUnavailableError("AnimeThemes");
  }
  return distinct[0]!;
}
