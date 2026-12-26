import { and, asc, count, eq, like, or, sql, type SQL } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, card, deck, deckCard, song } from "../db/schema.ts";
import { animeCoverUrl } from "./animeCoverSql.ts";
import { cardSearchCondition, scopeFilter } from "./cards.ts";
import { offlinePlayableCondition } from "./offlinePlayable.ts";
import { parsePage } from "./pagination.ts";
import { hasLocalFile } from "./partyDownload.ts";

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
}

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
  const { view, group, q, page } = body as { view?: unknown; group?: unknown; q?: unknown; page?: unknown };
  if (view !== "songs" && !isGroupType(view)) return { error: "view must be 'artist', 'anime', 'created', or 'songs'" };

  let parsedGroup: LibraryQuery["group"] = null;
  if (group !== undefined && group !== null) {
    const { type, id } = group as { type?: unknown; id?: unknown };
    if (!isGroupType(type) || !Number.isInteger(id) || (id as number) <= 0) return { error: "group needs a type and an id" };
    parsedGroup = { type, id: id as number };
  }
  return { view, group: parsedGroup, q: typeof q === "string" ? q.trim() : "", page: parsePage(page) };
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
    .where(and(query.q ? search() : undefined, offlinePlayableCondition()))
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
  const condition = and(query.group ? scopeFilter(query.group) : undefined, cardSearchCondition(query.q), offlinePlayableCondition());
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
