import { and, asc, count, countDistinct, eq, inArray, like, or, sql, type SQL } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, card, deck, deckCard, deckTrack, myDeck, reviewLog, song } from "../db/schema.ts";
import { animeCoverUrl } from "./animeCoverSql.ts";
import { getOwnDueCounts, type Paginated } from "./cards.ts";
import { scheduleKey, type DeckRef } from "./newCards.ts";
import type { DeckSource } from "./deckMembership.ts";
import { criterionCategories, DEFAULT_GRADING_CRITERION, type GradingCriterion } from "./gradingCriterion.ts";
import { deckImageUrl, deleteDeckImageFile } from "./deckImageStore.ts";
import { PAGE_SIZE } from "./pagination.ts";
import { deriveCounts, passCountExpr } from "./stats.ts";

interface StudyState {
  /** The gradings this deck is in My decks with; empty when it is not there. */
  studiedOn: GradingCriterion[];
  dueCount: number;
}

export interface ArtistDeck extends StudyState {
  id: number;
  name: string;
  cardCount: number;
  passRate: number | null;
}

export interface AnimeDeck extends StudyState {
  id: number;
  titleEnglish: string;
  titleRomaji: string;
  coverImageUrl: string | null;
  cardCount: number;
  passRate: number | null;
}

interface GradedReviewCounts {
  id: number;
  criterion: GradingCriterion;
  totalReviews: number;
  passCount: number;
}

/** The gradings each deck of this type is in My decks with. */
function studiedOnByDeck(type: DeckRef["type"]): Map<number, GradingCriterion[]> {
  const byDeck = new Map<number, GradingCriterion[]>();
  for (const { refId, gradingCriterion } of db.select().from(myDeck).where(eq(myDeck.type, type)).orderBy(asc(myDeck.id)).all()) {
    byDeck.set(refId, [...(byDeck.get(refId) ?? []), gradingCriterion]);
  }
  return byDeck;
}

/** A deck's pass rate covers the gradings it is studied on, or the anime title while it is not in My decks. */
function passRatesOf(type: DeckRef["type"], rows: readonly GradedReviewCounts[]): Map<number, number | null> {
  const studiedOn = studiedOnByDeck(type);
  const totals = new Map<number, { totalReviews: number; passCount: number }>();
  for (const row of rows) {
    // A combination itself still counts, for reviews logged when it had a schedule of its own.
    const counted: GradingCriterion[] = (studiedOn.get(row.id) ?? [DEFAULT_GRADING_CRITERION]).flatMap((criterion) => [criterion, ...criterionCategories(criterion)]);
    if (!counted.includes(row.criterion)) continue;
    const total = totals.get(row.id) ?? { totalReviews: 0, passCount: 0 };
    totals.set(row.id, { totalReviews: total.totalReviews + row.totalReviews, passCount: total.passCount + Number(row.passCount) });
  }
  return new Map([...totals].map(([id, total]) => [id, deriveCounts(total.totalReviews, total.passCount).passRate]));
}

const reviewCounts = { criterion: reviewLog.criterion, totalReviews: count(reviewLog.id), passCount: passCountExpr };

// Scoped to just the ids on the current page rather than every artist/anime
// with a card, and computed as a separate grouped query merged by id instead
// of joined into the cardCount query directly, which would fan out cardCount
// across each matching reviewLog row.
function passRatesByArtist(ids: number[]): Map<number, number | null> {
  if (ids.length === 0) return new Map();
  const rows = db
    .select({ id: song.artistId, ...reviewCounts })
    .from(reviewLog)
    .innerJoin(card, eq(reviewLog.cardId, card.id))
    .innerJoin(song, eq(card.songId, song.id))
    .where(inArray(song.artistId, ids))
    .groupBy(song.artistId, reviewLog.criterion)
    .all();
  return passRatesOf("artist", rows);
}

function passRatesByAnime(ids: number[]): Map<number, number | null> {
  if (ids.length === 0) return new Map();
  const rows = db
    .select({ id: song.animeId, ...reviewCounts })
    .from(reviewLog)
    .innerJoin(card, eq(reviewLog.cardId, card.id))
    .innerJoin(song, eq(card.songId, song.id))
    .where(inArray(song.animeId, ids))
    .groupBy(song.animeId, reviewLog.criterion)
    .all();
  return passRatesOf("anime", rows);
}

function passRatesByManualDeck(ids: number[]): Map<number, number | null> {
  if (ids.length === 0) return new Map();
  const rows = db
    .select({ id: deckCard.deckId, ...reviewCounts })
    .from(reviewLog)
    .innerJoin(deckCard, eq(reviewLog.cardId, deckCard.cardId))
    .where(inArray(deckCard.deckId, ids))
    .groupBy(deckCard.deckId, reviewLog.criterion)
    .all();
  return passRatesOf("created", rows);
}

/** What each of these decks adds to a listing: how it is studied, and what is due across those gradings. */
function studyStateOf(type: DeckRef["type"], items: readonly { id: number }[]): Map<number, StudyState> {
  const byDeck = studiedOnByDeck(type);
  return new Map(
    items.map(({ id }) => {
      const studiedOn = byDeck.get(id) ?? [];
      const due = studiedOn.length ? getOwnDueCounts({ type, id }) : null;
      return [id, { studiedOn, dueCount: due ? due.new + due.learning + due.review : 0 }];
    }),
  );
}

function artistSearchCondition(query?: string) {
  const trimmed = query?.trim();
  if (!trimmed) return undefined;
  return like(artist.name, `%${trimmed}%`);
}

export function listArtistDecks(page: number, query?: string): Paginated<ArtistDeck> {
  const condition = artistSearchCondition(query);

  const totalBase = db
    .select({ count: countDistinct(artist.id) })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(artist, eq(song.artistId, artist.id));
  const total = (condition ? totalBase.where(condition) : totalBase).get()!.count;

  const itemsBase = db
    .select({ id: artist.id, name: artist.name, cardCount: count(card.id) })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(artist, eq(song.artistId, artist.id));
  const items = (condition ? itemsBase.where(condition) : itemsBase)
    .groupBy(artist.id)
    .orderBy(artist.name)
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .all();

  const ids = items.map((item) => item.id);
  const passRates = passRatesByArtist(ids);
  const studyState = studyStateOf("artist", items);
  return {
    items: items.map((item) => ({
      ...item,
      passRate: passRates.get(item.id) ?? null,
      ...studyState.get(item.id)!,
    })),
    total,
  };
}

function animeSearchCondition(query?: string) {
  const trimmed = query?.trim();
  if (!trimmed) return undefined;
  const pattern = `%${trimmed}%`;
  return or(like(anime.titleEnglish, pattern), like(anime.titleRomaji, pattern), like(anime.titleNative, pattern));
}

export function listAnimeDecks(page: number, query?: string): Paginated<AnimeDeck> {
  const condition = animeSearchCondition(query);

  const totalBase = db
    .select({ count: countDistinct(anime.id) })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(anime, eq(song.animeId, anime.id));
  const total = (condition ? totalBase.where(condition) : totalBase).get()!.count;

  const itemsBase = db
    .select({
      id: anime.id,
      titleEnglish: anime.titleEnglish,
      titleRomaji: anime.titleRomaji,
      coverImageUrl: animeCoverUrl,
      cardCount: count(card.id),
    })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(anime, eq(song.animeId, anime.id));
  const items = (condition ? itemsBase.where(condition) : itemsBase)
    .groupBy(anime.id)
    .orderBy(anime.titleEnglish)
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .all();

  const ids = items.map((item) => item.id);
  const passRates = passRatesByAnime(ids);
  const studyState = studyStateOf("anime", items);
  return {
    items: items.map((item) => ({
      ...item,
      passRate: passRates.get(item.id) ?? null,
      ...studyState.get(item.id)!,
    })),
    total,
  };
}

export function getArtistLabel(id: number): string | undefined {
  return db.select({ name: artist.name }).from(artist).where(eq(artist.id, id)).get()?.name;
}

export function getAnimeLabel(id: number): string | undefined {
  return db.select({ titleEnglish: anime.titleEnglish }).from(anime).where(eq(anime.id, id)).get()?.titleEnglish;
}

export interface ManualDeck {
  id: number;
  name: string;
  createdAt: Date;
  cardCount: number;
  passRate: number | null;
  imageUrl: string | null;
}

function manualDeckSearchCondition(query?: string) {
  const trimmed = query?.trim();
  if (!trimmed) return undefined;
  return like(deck.name, `%${trimmed}%`);
}

export function listManualDecks(page: number, query?: string): Paginated<ManualDeck & StudyState> {
  const condition = manualDeckSearchCondition(query);

  const totalBase = db.select({ count: count(deck.id) }).from(deck);
  const total = (condition ? totalBase.where(condition) : totalBase).get()!.count;

  const itemsBase = db
    .select({
      id: deck.id,
      name: deck.name,
      createdAt: deck.createdAt,
      imagePath: deck.imagePath,
      cardCount: count(deckCard.id),
    })
    .from(deck)
    .leftJoin(deckCard, eq(deck.id, deckCard.deckId));
  const items = (condition ? itemsBase.where(condition) : itemsBase)
    .groupBy(deck.id)
    .orderBy(deck.name)
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .all();

  const passRates = passRatesByManualDeck(items.map((item) => item.id));
  const studyState = studyStateOf("created", items);
  return {
    items: items.map(({ imagePath, ...item }) => ({
      ...item,
      passRate: passRates.get(item.id) ?? null,
      imageUrl: deckImageUrl(item.id, imagePath),
      ...studyState.get(item.id)!,
    })),
    total,
  };
}

export function getManualDeckLabel(id: number): string | undefined {
  return db.select({ name: deck.name }).from(deck).where(eq(deck.id, id)).get()?.name;
}

function nameExists(name: string, excludeId?: number): boolean {
  const existing = db.select({ id: deck.id }).from(deck).where(eq(deck.name, name)).get();
  return existing !== undefined && existing.id !== excludeId;
}

function countCardsInDeck(deckId: number): number {
  return db.select({ count: count(deckCard.id) }).from(deckCard).where(eq(deckCard.deckId, deckId)).get()!.count;
}

function withImageUrl<T extends { id: number; imagePath: string | null }>(row: T) {
  const { imagePath, ...rest } = row;
  return { ...rest, imageUrl: deckImageUrl(row.id, imagePath) };
}

export type ManualDeckResult = { error: string } | { notFound: true } | { deck: ManualDeck };

export function createManualDeck(rawName: string): ManualDeckResult {
  const name = rawName.trim();
  if (!name) {
    return { error: "Deck name is required." };
  }
  if (nameExists(name)) {
    return { error: "A deck with this name already exists." };
  }

  const inserted = db.insert(deck).values({ name }).returning().get();
  return { deck: { ...withImageUrl(inserted), cardCount: countCardsInDeck(inserted.id), passRate: null } };
}

export function renameManualDeck(id: number, rawName: string): ManualDeckResult {
  const existing = db.select().from(deck).where(eq(deck.id, id)).get();
  if (!existing) {
    return { notFound: true };
  }

  const name = rawName.trim();
  if (!name) {
    return { error: "Deck name is required." };
  }
  if (nameExists(name, id)) {
    return { error: "A deck with this name already exists." };
  }

  const updated = db.update(deck).set({ name }).where(eq(deck.id, id)).returning().get();
  return { deck: { ...withImageUrl(updated), cardCount: countCardsInDeck(id), passRate: passRatesByManualDeck([id]).get(id) ?? null } };
}

export function deleteManualDeck(id: number): boolean {
  const imagePath = db.select({ imagePath: deck.imagePath }).from(deck).where(eq(deck.id, id)).get()?.imagePath ?? null;
  const result = db.delete(deck).where(eq(deck.id, id)).run();
  db.delete(myDeck).where(and(eq(myDeck.type, "created"), eq(myDeck.refId, id))).run();
  db.delete(deckTrack).where(eq(deckTrack.schedule, scheduleKey({ type: "created", id }))).run();
  if (result.changes > 0) deleteDeckImageFile(imagePath);
  return result.changes > 0;
}

export function getDeckMembershipsByCard(): Record<number, number[]> {
  const rows = db.select({ cardId: deckCard.cardId, deckId: deckCard.deckId }).from(deckCard).all();
  const result: Record<number, number[]> = {};
  for (const row of rows) {
    (result[row.cardId] ??= []).push(row.deckId);
  }
  return result;
}

export type DeckCardMembershipResult = { notFound: true } | { success: true };

export function addCardToDeck(deckId: number, cardId: number): DeckCardMembershipResult {
  const deckExists = db.select({ id: deck.id }).from(deck).where(eq(deck.id, deckId)).get();
  const cardExists = db.select({ id: card.id }).from(card).where(eq(card.id, cardId)).get();
  if (!deckExists || !cardExists) {
    return { notFound: true };
  }

  db.insert(deckCard).values({ deckId, cardId }).onConflictDoNothing().run();
  return { success: true };
}

export type BulkDeckAddResult = { notFound: true } | { added: number[]; notFound: number[] };

/** Adds many cards to one deck. Already-member cards are counted as added, since the insert is idempotent. */
export function addCardsToDeck(deckId: number, cardIds: readonly number[]): BulkDeckAddResult {
  const deckExists = db.select({ id: deck.id }).from(deck).where(eq(deck.id, deckId)).get();
  if (!deckExists) {
    return { notFound: true };
  }

  const existing = db
    .select({ id: card.id })
    .from(card)
    .where(inArray(card.id, [...cardIds]))
    .all();
  const added = existing.map((row) => row.id);
  const present = new Set(added);

  if (added.length) {
    db.insert(deckCard)
      .values(added.map((cardId) => ({ deckId, cardId })))
      .onConflictDoNothing()
      .run();
  }

  return { added, notFound: cardIds.filter((id) => !present.has(id)) };
}

/** Links cards to a deck, reporting how many were already members. Assumes the deck and cards exist. */
export function linkCardsToDeck(deckId: number, cardIds: readonly number[]): { addedToDeck: number; alreadyInDeck: number } {
  if (cardIds.length === 0) return { addedToDeck: 0, alreadyInDeck: 0 };
  const members = new Set(
    db.select({ cardId: deckCard.cardId }).from(deckCard)
      .where(and(eq(deckCard.deckId, deckId), inArray(deckCard.cardId, [...cardIds])))
      .all()
      .map((row) => row.cardId),
  );
  const fresh = [...new Set(cardIds)].filter((id) => !members.has(id));
  if (fresh.length) {
    db.insert(deckCard).values(fresh.map((cardId) => ({ deckId, cardId }))).onConflictDoNothing().run();
  }
  return { addedToDeck: fresh.length, alreadyInDeck: members.size };
}

export type CopyCardsResult =
  | { notFound: true }
  | { added: number; alreadyInDeck: number; missingSources: DeckSource[] };

function sourceExists(source: DeckSource): boolean {
  const table = source.type === "artist" ? artist : source.type === "anime" ? anime : deck;
  return db.select({ id: table.id }).from(table).where(eq(table.id, source.id)).get() !== undefined;
}

function sourceCardCondition(source: DeckSource): SQL {
  if (source.type === "created") {
    return inArray(card.id, db.select({ id: deckCard.cardId }).from(deckCard).where(eq(deckCard.deckId, source.id)));
  }
  const column = source.type === "artist" ? song.artistId : song.animeId;
  return inArray(card.songId, db.select({ id: song.id }).from(song).where(eq(column, source.id)));
}

/** Links every card of the given source decks into a manual deck, as a one-time snapshot. */
export function copyCardsFromDecks(deckId: number, sources: readonly DeckSource[]): CopyCardsResult {
  const deckExists = db.select({ id: deck.id }).from(deck).where(eq(deck.id, deckId)).get();
  if (!deckExists) {
    return { notFound: true };
  }

  const missingSources = sources.filter((source) => !sourceExists(source));
  const present = sources.filter((source) => !missingSources.includes(source));
  if (!present.length) {
    return { added: 0, alreadyInDeck: 0, missingSources };
  }

  const condition = or(...present.map(sourceCardCondition))!;

  // INSERT ... SELECT keeps every card id inside SQLite, so a large artist deck
  // never runs into the bound-parameter limit a cardIds list would.
  return db.transaction(() => {
    const distinctSourceCards = db.select({ n: count() }).from(card).where(condition).get()!.n;
    const { changes } = db.run(
      sql`insert into ${deckCard} (${sql.identifier(deckCard.deckId.name)}, ${sql.identifier(deckCard.cardId.name)})
          select ${deckId}, ${card.id} from ${card} where ${condition}
          on conflict do nothing`,
    );
    return { added: changes, alreadyInDeck: distinctSourceCards - changes, missingSources };
  });
}

export function removeCardFromDeck(deckId: number, cardId: number): DeckCardMembershipResult {
  const deckExists = db.select({ id: deck.id }).from(deck).where(eq(deck.id, deckId)).get();
  if (!deckExists) {
    return { notFound: true };
  }

  db.delete(deckCard).where(and(eq(deckCard.deckId, deckId), eq(deckCard.cardId, cardId))).run();
  return { success: true };
}
