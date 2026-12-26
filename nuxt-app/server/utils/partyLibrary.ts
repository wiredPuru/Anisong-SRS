import { and, asc, count, eq, like, or, sql, type SQL } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, card, deck, deckCard, song } from "../db/schema.ts";
import { animeCoverUrl } from "./animeCoverSql.ts";
import { cardSearchCondition, scopeFilter } from "./cards.ts";
import { offlinePlayableCondition } from "./offlinePlayable.ts";
import { parsePage } from "./pagination.ts";
import { hasLocalFile } from "./partyDownload.ts";
import { PARTY_LOAD_MAX } from "./partyGame.ts";
import { listPartyQueueIds } from "./partySources.ts";
import { parseStudyFilters, studyFilterCondition, type StudyFilters } from "./studyFilters.ts";

export const LIBRARY_PAGE_SIZE = 50;

const GROUP_TYPES = ["artist", "anime", "created"] as const;
type LibraryGroupType = (typeof GROUP_TYPES)[number];
export type LibraryView = LibraryGroupType | "songs";

export interface LibraryQuery {
  view: LibraryView;
  /** The opened artist, anime or deck; only read with the songs view. */
  group: { type: LibraryGroupType; id: number } | null;
  q: string;
  page: number;
  filters: StudyFilters | null;
}

export interface LibraryPick {
  type: LibraryGroupType | "song";
  id: number;
}

export const LIBRARY_PICK_MAX = 500;

export interface LibraryGroupRow {
  id: number;
  label: string;
  sublabel: string | null;
  coverUrl: string | null;
  cardCount: number;
}

export interface LibrarySongRow {
  cardId: number;
  animeTitle: string;
  songTitle: string;
  artistName: string;
  themeSlot: string;
  downloaded: boolean;
  coverUrl: string | null;
}

export interface LibraryPage {
  groups: LibraryGroupRow[];
  songs: LibrarySongRow[];
  total: number;
  hasMore: boolean;
}

function isGroupType(value: unknown): value is LibraryGroupType {
  return GROUP_TYPES.includes(value as LibraryGroupType);
}

export function parseLibraryQuery(body: unknown): LibraryQuery | { error: string } {
  if (typeof body !== "object" || body === null) return { error: "A library query is required" };
  const { view, group, q, page, filters } = body as { view?: unknown; group?: unknown; q?: unknown; page?: unknown; filters?: unknown };
  if (view !== "songs" && !isGroupType(view)) return { error: "view must be 'artist', 'anime', 'created', or 'songs'" };

  let parsedGroup: LibraryQuery["group"] = null;
  if (group !== undefined && group !== null) {
    const { type, id } = group as { type?: unknown; id?: unknown };
    if (!isGroupType(type) || !Number.isInteger(id) || (id as number) <= 0) return { error: "group needs a type and an id" };
    parsedGroup = { type, id: id as number };
  }
  const parsedFilters = parseStudyFilters(filters);
  if ("error" in parsedFilters) return parsedFilters;
  return { view, group: parsedGroup, q: typeof q === "string" ? q.trim() : "", page: parsePage(page), filters: parsedFilters.filters };
}

// The host door does not serve /api/anime, so a saved cover goes through its own wrapper.
export function hostCoverUrl(url: string | null): string | null {
  return url?.startsWith("/api/anime/cover?") ? url.replace("/api/anime/cover?", "/api/party/host/library/cover?") : url;
}

const byName = (column: SQL | typeof artist.name | typeof anime.titleRomaji | typeof deck.name) => sql`${column} collate nocase`;

function listGroups(query: LibraryQuery): LibraryPage {
  const pattern = `%${query.q}%`;
  const named = { artist, anime, created: deck }[query.view as LibraryGroupType];
  const search = {
    artist: () => like(artist.name, pattern),
    anime: () => or(like(anime.titleEnglish, pattern), like(anime.titleRomaji, pattern), like(anime.titleNative, pattern)),
    created: () => like(deck.name, pattern),
  }[query.view as LibraryGroupType];
  const isAnime = query.view === "anime";
  const label = { artist: artist.name, anime: anime.titleEnglish, created: deck.name }[query.view as LibraryGroupType];

  const base = db
    .select({
      id: named.id,
      label: sql<string>`${label}`,
      sublabel: isAnime ? sql<string | null>`${anime.titleRomaji}` : sql<null>`null`,
      coverUrl: isAnime ? animeCoverUrl : sql<null>`null`,
      cardCount: count(card.id),
    })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(artist, eq(song.artistId, artist.id))
    .innerJoin(anime, eq(song.animeId, anime.id))
    .$dynamic();
  // Joined only for decks: a card in two decks would otherwise count twice.
  const joined = query.view === "created"
    ? base.innerJoin(deckCard, eq(deckCard.cardId, card.id)).innerJoin(deck, eq(deck.id, deckCard.deckId))
    : base;
  const rows = joined
    .where(and(query.q ? search() : undefined, studyFilterCondition(query.filters), offlinePlayableCondition()))
    .groupBy(named.id)
    .orderBy(byName(label), asc(named.id))
    .all();

  const start = (query.page - 1) * LIBRARY_PAGE_SIZE;
  const groups = rows.slice(start, start + LIBRARY_PAGE_SIZE).map((row) => ({
    ...row,
    sublabel: row.sublabel === row.label ? null : row.sublabel,
    coverUrl: hostCoverUrl(row.coverUrl),
  }));
  return { groups, songs: [], total: rows.length, hasMore: start + groups.length < rows.length };
}

function listSongs(query: LibraryQuery): LibraryPage {
  const condition = and(query.group ? scopeFilter(query.group) : undefined, cardSearchCondition(query.q, { studyFilters: query.filters }), offlinePlayableCondition());
  const total = db
    .select({ n: count(card.id) })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(artist, eq(song.artistId, artist.id))
    .innerJoin(anime, eq(song.animeId, anime.id))
    .where(condition)
    .get()!.n;
  const start = (query.page - 1) * LIBRARY_PAGE_SIZE;
  const rows = db
    .select({
      cardId: card.id,
      animeTitle: anime.titleEnglish,
      songTitle: song.title,
      artistName: artist.name,
      themeSlot: song.themeSlot,
      localVideoPath: card.localVideoPath,
      localAudioPath: card.localAudioPath,
      coverUrl: animeCoverUrl,
    })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(artist, eq(song.artistId, artist.id))
    .innerJoin(anime, eq(song.animeId, anime.id))
    .where(condition)
    .orderBy(byName(anime.titleRomaji), asc(song.themeSlot), asc(card.id))
    .limit(LIBRARY_PAGE_SIZE)
    .offset(start)
    .all();
  const songs = rows.map(({ localVideoPath, localAudioPath, coverUrl, ...row }) => ({
    ...row,
    downloaded: hasLocalFile({ localVideoPath, localAudioPath }),
    coverUrl: hostCoverUrl(coverUrl),
  }));
  return { groups: [], songs, total, hasMore: start + songs.length < total };
}

/** One page of the library for the party host: artists, anime or decks with their song counts, or songs. */
export function listLibrary(query: LibraryQuery): LibraryPage {
  return query.view === "songs" ? listSongs(query) : listGroups(query);
}

export function parseLibraryPicks(body: unknown): { picks: LibraryPick[]; filters: StudyFilters | null } | { error: string } {
  if (typeof body !== "object" || body === null) return { error: "picks are required" };
  const { picks, filters } = body as { picks?: unknown; filters?: unknown };
  if (!Array.isArray(picks) || !picks.length || picks.length > LIBRARY_PICK_MAX) return { error: `picks must hold 1-${LIBRARY_PICK_MAX} entries` };
  const parsed: LibraryPick[] = [];
  for (const pick of picks) {
    const { type, id } = (pick ?? {}) as { type?: unknown; id?: unknown };
    if ((type !== "song" && !isGroupType(type)) || !Number.isInteger(id) || (id as number) <= 0) return { error: "Each pick needs a type and an id" };
    parsed.push({ type, id: id as number });
  }
  const parsedFilters = parseStudyFilters(filters);
  if ("error" in parsedFilters) return parsedFilters;
  return { picks: parsed, filters: parsedFilters.filters };
}

/** The cards behind a mixed selection, in pick order, each once. Filters narrow the groups; a song picked by itself always counts. */
export function resolveLibraryPicks(picks: readonly LibraryPick[], filters: StudyFilters | null): { cardIds: number[]; total: number } {
  const ids = new Set<number>();
  for (const { type, id } of picks) {
    if (type === "song") ids.add(id);
    else for (const cardId of listPartyQueueIds({ type, id }, filters, false, false).cardIds) ids.add(cardId);
  }
  return { cardIds: [...ids].slice(0, PARTY_LOAD_MAX), total: ids.size };
}
