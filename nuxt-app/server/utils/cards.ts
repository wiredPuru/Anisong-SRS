import { existsSync, statSync, unlinkSync } from "node:fs";
import { isAbsolute, normalize } from "node:path";
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, like, lte, ne, notInArray, or, sql } from "drizzle-orm";
import type { AnimeTag } from "../lib/anilist.ts";
import { db } from "../db/client.ts";
import { anime, artist, card, deckCard, reviewLog, song } from "../db/schema.ts";
import { animeCoverUrl } from "./animeCoverSql.ts";
import type { AudioFirstStyle } from "./cardAudioFirst.ts";
import { cardStatusExpr, type CardStatus } from "./cardStatus.ts";
import { offlinePlayableCondition } from "./offlinePlayable.ts";
import { getDayStartHour, getThemesOnly, isPathWithinLibrary } from "./mediaLibrary.ts";
import { studyDayNumber } from "./dayStart.ts";
import { trackBoxExpr, trackDueCondition, trackNextReviewAtExpr, trackStreakExpr, type ScheduleKey } from "./cardTrack.ts";
import { criterionCategories, DEFAULT_GRADING_CRITERION, GRADING_CATEGORIES, type GradingCategory, type GradingCriterion } from "./gradingCriterion.ts";
import { getOrCreateArtist } from "./lookup.ts";
import { anyDeckMembers, bySchedule, deckMembers, drawNewCards, introducedTodayByFeed, isNewCondition, listFeeds, listOwnFeeds, type DeckFeed, type DeckRef } from "./newCards.ts";
import { PAGE_SIZE } from "./pagination.ts";
import { removeCachedStream } from "./streamCache.ts";
import { studyFilterCondition, type StudyFilters, type ThemeMixWeights, type ThemeType } from "./studyFilters.ts";
import { pickMixedType, typeOfSlot } from "./themeMix.ts";

export interface Paginated<T> {
  items: T[];
  total: number;
}

export interface CardWithDetails {
  id: number;
  songId: number;
  localVideoPath: string | null;
  localAudioPath: string | null;
  animethemesVideoUrl: string | null;
  animethemesAudioUrl: string | null;
  notes: string | null;
  suspended: boolean;
  known: boolean;
  audioFirst: boolean;
  audioFirstStyle: AudioFirstStyle;
  playsAsAudio: boolean;
  status: CardStatus;
  box: number;
  streak: number;
  nextReviewAt: Date;
  createdAt: Date;
  songTitle: string;
  songTitleNative: string;
  themeSlot: string;
  artistId: number;
  artistName: string;
  animeId: number;
  animeAniListId: number;
  animeAnimethemesSlug: string | null;
  animethemesVideoSlug: string | null;
  animeTitleEnglish: string;
  animeTitleRomaji: string;
  animeTitleNative: string;
  animeCoverImageUrl: string | null;
  animeYear: number | null;
  animeSeason: string | null;
  animeFormat: string | null;
  animeAverageScore: number | null;
  animeStudios: string[];
  animeTags: AnimeTag[];
}

// box/streak/nextReviewAt describe whichever track was asked for, so the same
// CardWithDetails shape serves both /api/cards (always the title track) and
// /api/study/next (the active scope's track). The criterion travels alongside
// in the study response rather than being added to the card shape, which is
// hand-mirrored client-side (F-09) and must not drift.
const cardSelection = (criterion: GradingCriterion, schedule: ScheduleKey) => ({
  id: card.id,
  songId: card.songId,
  localVideoPath: card.localVideoPath,
  localAudioPath: card.localAudioPath,
  animethemesVideoUrl: card.animethemesVideoUrl,
  animethemesAudioUrl: card.animethemesAudioUrl,
  notes: card.notes,
  suspended: card.suspended,
  known: card.known,
  audioFirst: card.audioFirst,
  audioFirstStyle: card.audioFirstStyle,
  playsAsAudio: card.playsAsAudio,
  status: cardStatusExpr,
  box: trackBoxExpr(criterion, schedule),
  streak: trackStreakExpr(criterion, schedule),
  nextReviewAt: trackNextReviewAtExpr(criterion, schedule),
  createdAt: card.createdAt,
  songTitle: song.title,
  songTitleNative: sql<string>`coalesce(${song.titleNative}, ${song.title})`,
  themeSlot: song.themeSlot,
  artistId: artist.id,
  artistName: artist.name,
  animeId: anime.id,
  animeAniListId: anime.aniListId,
  animeAnimethemesSlug: anime.animethemesSlug,
  animethemesVideoSlug: song.animethemesVideoSlug,
  animeTitleEnglish: anime.titleEnglish,
  animeTitleRomaji: anime.titleRomaji,
  animeTitleNative: anime.titleNative,
  animeCoverImageUrl: animeCoverUrl,
  animeYear: anime.year,
  animeSeason: anime.season,
  animeFormat: anime.format,
  animeAverageScore: anime.averageScore,
  animeStudios: anime.studios,
  animeTags: anime.tags,
});

function cardQuery(criterion: GradingCriterion = DEFAULT_GRADING_CRITERION, schedule: ScheduleKey = null) {
  return db
    .select(cardSelection(criterion, schedule))
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(artist, eq(song.artistId, artist.id))
    .innerJoin(anime, eq(song.animeId, anime.id));
}

export function searchCards(query: string): CardWithDetails[] {
  return cardQuery().where(like(song.title, `%${query}%`)).orderBy(desc(card.createdAt)).limit(5).all();
}

/** The /cards library toggles that narrow a search, or stand in for one. */
export interface CardListFilters {
  missingAnimeThemesMatch?: boolean;
  status?: CardStatus;
  /** Any local video or audio file, whatever its kind. */
  downloadedOnly?: boolean;
  /** Feature 76b's anime-level filters, so the library can be asked what Study can. */
  studyFilters?: StudyFilters | null;
}

export function cardSearchCondition(query?: string, filters: CardListFilters = {}) {
  const trimmed = query?.trim();
  const pattern = trimmed ? `%${trimmed}%` : undefined;
  const textCondition = pattern
    ? or(
        like(song.title, pattern),
        like(artist.name, pattern),
        like(anime.titleEnglish, pattern),
        like(anime.titleRomaji, pattern),
        like(anime.titleNative, pattern),
      )
    : undefined;
  const conditions = [
    textCondition,
    filters.missingAnimeThemesMatch ? isNull(song.animethemesThemeId) : undefined,
    filters.status ? eq(cardStatusExpr, filters.status) : undefined,
    filters.downloadedOnly ? or(isNotNull(card.localVideoPath), isNotNull(card.localAudioPath)) : undefined,
    studyFilterCondition(filters.studyFilters ?? null),
  ].filter((condition) => condition !== undefined);

  return conditions.length > 1 ? and(...conditions) : conditions[0];
}

export function listCards(page: number, query?: string, filters: CardListFilters = {}): Paginated<CardWithDetails> {
  const condition = cardSearchCondition(query, filters);

  const totalBase = db
    .select({ count: count(card.id) })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(artist, eq(song.artistId, artist.id))
    .innerJoin(anime, eq(song.animeId, anime.id));
  const total = (condition ? totalBase.where(condition) : totalBase).get()!.count;

  const itemsBase = cardQuery();
  const items = (condition ? itemsBase.where(condition) : itemsBase)
    .orderBy(desc(card.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .all();

  return { items, total };
}

/** Every card id matching at least one active filter, newest first, unpaged. */
export function listCardIds(query: string, filters: CardListFilters = {}): number[] {
  return db
    .select({ id: card.id })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(artist, eq(song.artistId, artist.id))
    .innerJoin(anime, eq(song.animeId, anime.id))
    .where(cardSearchCondition(query, filters))
    .orderBy(desc(card.createdAt))
    .all()
    .map((row) => row.id);
}

export function getCardWithDetails(
  id: number,
  criterion: GradingCriterion = DEFAULT_GRADING_CRITERION,
  schedule: ScheduleKey = null,
): CardWithDetails | undefined {
  return cardQuery(criterion, schedule).where(eq(card.id, id)).get();
}

export function cardExistsForSong(songId: number): boolean {
  return db.select({ id: card.id }).from(card).where(eq(card.songId, songId)).get() !== undefined;
}

export function getCardsBySongIds(songIds: number[]): CardWithDetails[] {
  if (!songIds.length) return [];
  return cardQuery().where(inArray(card.songId, songIds)).all();
}

export function getCardsByIds(ids: number[]): CardWithDetails[] {
  if (!ids.length) return [];
  return cardQuery().where(inArray(card.id, ids)).all();
}

export function listCardsByArtist(artistId: number, page: number, query?: string): Paginated<CardWithDetails> {
  const searchCondition = cardSearchCondition(query);
  const scopeCondition = eq(artist.id, artistId);
  const condition = searchCondition ? and(scopeCondition, searchCondition) : scopeCondition;

  const total = db
    .select({ count: count(card.id) })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(artist, eq(song.artistId, artist.id))
    .innerJoin(anime, eq(song.animeId, anime.id))
    .where(condition)
    .get()!.count;

  const items = cardQuery()
    .where(condition)
    .orderBy(desc(card.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .all();

  return { items, total };
}

export function listCardsByAnime(animeId: number, page: number, query?: string): Paginated<CardWithDetails> {
  const searchCondition = cardSearchCondition(query);
  const scopeCondition = eq(anime.id, animeId);
  const condition = searchCondition ? and(scopeCondition, searchCondition) : scopeCondition;

  const total = db
    .select({ count: count(card.id) })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(artist, eq(song.artistId, artist.id))
    .innerJoin(anime, eq(song.animeId, anime.id))
    .where(condition)
    .get()!.count;

  const items = cardQuery()
    .where(condition)
    .orderBy(desc(card.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .all();

  return { items, total };
}

export function listCardsByManualDeck(deckId: number, page: number, query?: string): Paginated<CardWithDetails> {
  const searchCondition = cardSearchCondition(query);
  const scopeCondition = eq(deckCard.deckId, deckId);
  const condition = searchCondition ? and(scopeCondition, searchCondition) : scopeCondition;

  const total = db
    .select({ count: count(card.id) })
    .from(card)
    .innerJoin(deckCard, eq(card.id, deckCard.cardId))
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(artist, eq(song.artistId, artist.id))
    .innerJoin(anime, eq(song.animeId, anime.id))
    .where(condition)
    .get()!.count;

  const items = cardQuery()
    .innerJoin(deckCard, eq(card.id, deckCard.cardId))
    .where(condition)
    .orderBy(desc(card.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .all();

  return { items, total };
}

export type StudyScope =
  | { type: "all" }
  | { type: "artist"; id: number }
  | { type: "anime"; id: number }
  | { type: "created"; id: number };

// The entries of My decks behind this scope: one deck answers for itself (or not
// at all when it is not in My decks), Study all draws on every one.
function feedsFor(scope: StudyScope, criterion: GradingCriterion): DeckFeed[] {
  return listFeeds(criterion, scope.type === "all" ? null : scope);
}

// One session follows one schedule: a deck's own, or the shared one.
const scheduleOf = (feeds: readonly DeckFeed[]): ScheduleKey => feeds[0]?.schedule ?? null;

/** Today's new cards against the daily numbers of the decks feeding this scope. */
export function getNewCardsTodayInfo(
  scope: StudyScope = { type: "all" },
  criterion: GradingCriterion = DEFAULT_GRADING_CRITERION,
): { introduced: number; limit: number } {
  const feeds = feedsFor(scope, criterion);
  const introduced = introducedTodayByFeed(feeds);
  return {
    introduced: feeds.reduce((total, feed) => total + (introduced.get(feed.id) ?? 0), 0),
    limit: feeds.reduce((total, feed) => total + feed.newCardsPerDay, 0),
  };
}

/** Cards Study may ever serve, due or not. */
export function inRotation() {
  const active = and(eq(card.suspended, false), eq(card.known, false));
  // A subquery, not a join, so the callers sharing this condition keep their
  // own join lists (deck tile counts group by artist/anime id).
  return getThemesOnly()
    ? and(active, inArray(card.songId, db.select({ id: song.id }).from(song).where(isNotNull(song.animethemesThemeId))))
    : active;
}

// In rotation and due on this track, new cards included and uncapped.
export function rotationCondition(criterion: GradingCriterion, schedule: ScheduleKey = null) {
  return and(trackDueCondition(criterion, new Date(), schedule), inRotation());
}

const itemKey = (schedule: ScheduleKey, category: GradingCategory, cardId: number) => `${schedule ?? ""}:${category}:${cardId}`;

// What today's deck numbers still allow to be started, as itemKeys. Drawn after
// the study filters, so a filtered session fills its number from the cards it
// can actually serve.
function allowedNewItems(feeds: readonly DeckFeed[], filters: StudyFilters | null): Set<string> {
  const candidates = feeds
    .filter((feed) => feed.newCardsPerDay > 0)
    .flatMap((feed) =>
      feed.draws.flatMap((category) =>
        db
          .select({ cardId: card.id })
          .from(card)
          .innerJoin(song, eq(card.songId, song.id))
          .innerJoin(artist, eq(song.artistId, artist.id))
          .innerJoin(anime, eq(song.animeId, anime.id))
          .where(and(deckMembers(feed.deck), isNewCondition(category, feed.schedule), rotationCondition(category, feed.schedule), studyFilterCondition(filters), offlinePlayableCondition()))
          .all()
          .map(({ cardId }) => ({ deckId: feed.id, cardId, category, schedule: feed.schedule })),
      ),
    );
  const dayKey = studyDayNumber(new Date(), getDayStartHour());
  const drawn = drawNewCards(feeds, introducedTodayByFeed(feeds), candidates, (id) => dailyTieBreakRank(id, dayKey));
  return new Set(drawn.map(({ schedule, category, cardId }) => itemKey(schedule, category, cardId)));
}

/** One category of one card that is due. */
interface DueItem extends StudyAsk {
  cardId: number;
  themeSlot: string;
  nextReviewAt: Date;
}

// Everything these decks have due, a card once for each category that is. Going
// past the daily numbers lets every new one in.
function listDueItems(
  feeds: readonly DeckFeed[],
  includeNewBeyondLimit: boolean,
  filters: StudyFilters | null,
  excludedIds: readonly number[],
): DueItem[] {
  const allowed = includeNewBeyondLimit ? null : allowedNewItems(feeds, filters);
  const groups = bySchedule(feeds).flatMap(([schedule, group]) => GRADING_CATEGORIES.map((category) => ({ schedule, category, decks: group.filter((feed) => feed.serves.includes(category)) })));
  return groups.flatMap(({ schedule, category, decks }) => {
    if (decks.length === 0) return [];
    return db
      .select({ cardId: card.id, themeSlot: song.themeSlot, nextReviewAt: trackNextReviewAtExpr(category, schedule), ...askSelection(category, schedule) })
      .from(card)
      .innerJoin(song, eq(card.songId, song.id))
      .innerJoin(artist, eq(song.artistId, artist.id))
      .innerJoin(anime, eq(song.animeId, anime.id))
      .where(and(rotationCondition(category, schedule), anyDeckMembers(decks), studyFilterCondition(filters), offlinePlayableCondition(), notBuried(excludedIds)))
      .all()
      .filter((row) => row.kind !== "new" || !allowed || allowed.has(itemKey(schedule, category, row.cardId)))
      .map((row) => ({ ...row, category }));
  });
}

/** Everything due across all of one deck's versions in My decks, or across the whole of My decks, each thing to learn counted once on each schedule. */
export function getOwnDueCounts(only: DeckRef | null = null): DueCounts {
  return countKinds(listDueItems(listOwnFeeds(only), false, null, []));
}

/** What the decks with their own schedule have due of one category, which Study all leaves out. */
export function getOwnScheduleDue(category: GradingCategory): number {
  return listDueItems(listOwnFeeds().filter((feed) => feed.schedule), false, null, []).filter((item) => item.category === category).length;
}

/** The cards Study may serve on this track: everything in My decks rather than the whole library. */
export function studyMembers(criterion: GradingCriterion) {
  return anyDeckMembers(listFeeds(criterion));
}

export function scopeFilter(scope: StudyScope) {
  if (scope.type === "artist") return eq(artist.id, scope.id);
  if (scope.type === "anime") return eq(anime.id, scope.id);
  // A subquery rather than a join, so the due queries sharing this condition
  // keep their existing join lists.
  if (scope.type === "created") {
    return inArray(card.id, db.select({ id: deckCard.cardId }).from(deckCard).where(eq(deckCard.deckId, scope.id)));
  }
  return undefined;
}

// Cards buried for the rest of a Study session (feature 87) never come up,
// unlike `recentIds`, which only puts cards at the back of the queue.
function notBuried(excludedIds: readonly number[]) {
  return excludedIds.length > 0 ? notInArray(card.id, [...excludedIds]) : undefined;
}

function mix32(value: number): number {
  let x = value >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
}

// A stable pseudo-random rank for a card on a given day - same (id, dayKey)
// always yields the same value, but neighboring ids don't yield neighboring
// ranks (a naive hash keyed only on the low digits of `id` would, which
// degenerates back into insertion order for consecutive ids).
function dailyTieBreakRank(id: number, dayKey: number): number {
  const combined = (Math.imul(dayKey, 0x9e3779b1) ^ Math.imul(id, 0x85ebca6b)) >>> 0;
  return mix32(combined);
}

// Cards due together (e.g. a bulk import, or several box-1 fails from the
// same session) share the same nextReviewAt. Ties break by a per-card rank
// seeded on the study day rather than Math.random(): a genuinely
// more-overdue card (an earlier day) still wins, and same-day ties get a
// pseudo-random order that only changes when the day rolls over - instead of
// the same fixed row-insertion order forever, without reshuffling on every
// single call within one day. That stability is load-bearing, not
// incidental: getUpcomingDueCards's prefetch guess (server/api/study/next.get.ts)
// only warms the stream cache usefully if the *next* /api/study/next call
// actually serves the cards it predicted, which a fresh random draw every
// call made unlikely as soon as more than a couple of cards were tied on the
// same day. `pool` must already be sorted ascending by nextReviewAt.
export function pickRandomDueOrder<T extends { id: number; nextReviewAt: Date }>(
  pool: readonly T[],
  count: number,
  now: Date = new Date(),
  hour = getDayStartHour(),
): T[] {
  const dayKey = studyDayNumber(now, hour);
  const remaining = [...pool];
  const picks: T[] = [];

  while (remaining.length > 0 && picks.length < count) {
    const earliestDay = studyDayNumber(remaining[0].nextReviewAt, hour);
    let chosenIndex = -1;
    let chosenRank = -1;
    for (let index = 0; index < remaining.length; index += 1) {
      if (studyDayNumber(remaining[index].nextReviewAt, hour) !== earliestDay) continue;
      const rank = dailyTieBreakRank(remaining[index].id, dayKey);
      if (chosenIndex === -1 || rank < chosenRank) {
        chosenIndex = index;
        chosenRank = rank;
      }
    }
    picks.push(remaining[chosenIndex]);
    remaining.splice(chosenIndex, 1);
  }

  return picks;
}

// How many cards may be mid-learning (reviewed, still in box 1) before Study
// stops introducing new ones and repeats those instead.
export const LEARNING_BACKLOG_CAP = 5;

function pickNextDue<T extends DuePoolEntry>(
  remaining: readonly T[],
  learningIds: ReadonlySet<number>,
  recentIds: readonly number[],
  now: Date,
  hour: number,
): T | undefined {
  const reviews = remaining.filter((entry) => entry.box >= 2);
  if (reviews.length > 0) return pickRandomDueOrder(reviews, 1, now, hour)[0];

  const recent = new Set(recentIds);
  const learning = remaining.filter((entry) => entry.box === 1 && learningIds.has(entry.id));
  const settled = learning.filter((entry) => !recent.has(entry.id));
  if (settled.length > 0) return pickRandomDueOrder(settled, 1, now, hour)[0];

  if (learning.length < LEARNING_BACKLOG_CAP) {
    const fresh = remaining.filter((entry) => entry.box === 1 && !learningIds.has(entry.id));
    if (fresh.length > 0) return pickRandomDueOrder(fresh, 1, now, hour)[0];
  }
  return [...learning].sort((a, b) => recentIds.lastIndexOf(a.id) - recentIds.lastIndexOf(b.id))[0];
}

export interface DuePoolEntry {
  id: number;
  nextReviewAt: Date;
  box: number;
}

// Anki-style queue: due reviews (box 2+) first, then cards still being learned
// once they are out of the session's recent window, then new cards - but only
// while fewer than LEARNING_BACKLOG_CAP cards are mid-learning, so a few cards
// get repeated until they graduate before anything unseen appears. At the cap
// the learning card reviewed longest ago is served even if it is recent.
// `reviewedIds` are cards with a review for this track; a box-1 card outside
// it is new. `pool` must already be sorted ascending by nextReviewAt. Each pick
// is treated as reviewed next, so a multi-card lookahead matches serving.
export function orderDueQueue<T extends DuePoolEntry>(
  pool: readonly T[],
  reviewedIds: ReadonlySet<number>,
  recentIds: readonly number[],
  count: number,
  now: Date = new Date(),
  hour = getDayStartHour(),
): T[] {
  const remaining = [...pool];
  const recent = [...recentIds];
  const learningIds = new Set(pool.filter((entry) => entry.box === 1 && reviewedIds.has(entry.id)).map((entry) => entry.id));
  const picks: T[] = [];

  while (picks.length < count) {
    const next = pickNextDue(remaining, learningIds, recent, now, hour);
    if (!next) break;
    picks.push(next);
    remaining.splice(remaining.indexOf(next), 1);
    if (next.box === 1) {
      learningIds.add(next.id);
      recent.push(next.id);
    }
  }
  return picks;
}

/** A card in the queue, once, with every category of it that is due. */
interface QueueEntry extends DuePoolEntry {
  themeSlot: string;
  kind: DueKind;
  asks: StudyAsk[];
}

const KIND_ORDER: readonly DueKind[] = ["review", "learning", "new"];

// A card due for several things is asked all of them at once, and takes its place
// in the queue from the most pressing: a review, then learning, then new.
function toQueue(items: readonly DueItem[]): QueueEntry[] {
  return [...Map.groupBy(items, (item) => item.cardId)]
    .map(([id, due]) => {
      const lead = KIND_ORDER.flatMap((kind) => due.filter((item) => item.kind === kind))[0]!;
      const asks = due.map(({ category, kind, box, streak }) => ({ category, kind, box, streak }));
      return { id, themeSlot: lead.themeSlot, kind: lead.kind, box: lead.box, nextReviewAt: lead.nextReviewAt, asks };
    })
    .sort((a, b) => a.nextReviewAt.getTime() - b.nextReviewAt.getTime());
}

const learningIdsOf = (queue: readonly QueueEntry[]) => new Set(queue.filter((entry) => entry.kind === "learning").map((entry) => entry.id));

// The card's own box and streak are those of the first thing asked.
function toStudyCard({ id, asks }: Pick<QueueEntry, "id" | "asks">, schedule: ScheduleKey): StudyCard {
  return { ...cardQuery(asks[0]!.category, schedule).where(eq(card.id, id)).get()!, asks };
}

export function getNextDueCard(
  scope: StudyScope,
  includeNewBeyondLimit = false,
  criterion: GradingCriterion = DEFAULT_GRADING_CRITERION,
  filters: StudyFilters | null = null,
  recentIds: readonly number[] = [],
  excludedIds: readonly number[] = [],
  preferId: number | null = null,
): StudyCard | undefined {
  const feeds = feedsFor(scope, criterion);
  const queue = toQueue(listDueItems(feeds, includeNewBeyondLimit, filters, excludedIds));
  // Study asks for a just-undone card back first, but only if it still belongs
  // in this queue; otherwise the usual pick is the right answer.
  const preferred = preferId === null ? undefined : queue.find((entry) => entry.id === preferId);
  const next = preferred ?? orderDueQueue(narrowToMixedType(queue, filters?.themeMix ?? null), learningIdsOf(queue), recentIds, 1)[0];
  return next && toStudyCard(next, scheduleOf(feeds));
}

// With a theme mix, this draw's type is picked by weight among the types that
// have a due card, so the served stream follows the chosen ratio over time.
function narrowToMixedType<T extends { themeSlot: string }>(pool: T[], mix: ThemeMixWeights | null): T[] {
  if (!mix) return pool;
  const type = pickMixedType(mix, new Set(pool.map((entry) => typeOfSlot(entry.themeSlot)).filter((t): t is ThemeType => t !== null)));
  return type ? pool.filter((entry) => typeOfSlot(entry.themeSlot) === type) : pool;
}

export interface PracticeEntry {
  id: number;
  lastReviewedAt: number;
}

// Infinite mode (feature 95b): least recently reviewed first, never-reviewed
// cards (0) at the front in a per-day pseudo-random order, and cards the
// session just answered go last so a short pool does not repeat back to back.
export function pickPracticeId(
  pool: readonly PracticeEntry[],
  recentIds: readonly number[],
  preferId: number | null = null,
  now: Date = new Date(),
  hour = getDayStartHour(),
): number | undefined {
  if (preferId !== null && pool.some((entry) => entry.id === preferId)) return preferId;
  const dayKey = studyDayNumber(now, hour);
  const recent = new Set(recentIds);
  const byAge = (a: PracticeEntry, b: PracticeEntry) =>
    a.lastReviewedAt - b.lastReviewedAt || dailyTieBreakRank(a.id, dayKey) - dailyTieBreakRank(b.id, dayKey);
  const fresh = pool.filter((entry) => !recent.has(entry.id)).sort(byAge);
  if (fresh.length > 0) return fresh[0]!.id;
  return [...pool].sort((a, b) => recentIds.lastIndexOf(a.id) - recentIds.lastIndexOf(b.id))[0]?.id;
}

// A card to practice once nothing is due: anything in scope and filters that is
// not suspended, known, or buried, due or not, asked for all of it. Serving it never touches the schedule.
export function getPracticeCard(
  scope: StudyScope,
  criterion: GradingCriterion = DEFAULT_GRADING_CRITERION,
  filters: StudyFilters | null = null,
  recentIds: readonly number[] = [],
  excludedIds: readonly number[] = [],
  preferId: number | null = null,
): StudyCard | undefined {
  const categories = criterionCategories(criterion);
  const feeds = feedsFor(scope, criterion);
  const schedule = scheduleOf(feeds);
  const lastReviewed = sql<number>`coalesce((select max(${reviewLog.reviewedAt}) from ${reviewLog} where ${reviewLog.cardId} = ${card.id} and ${inArray(reviewLog.criterion, categories)} and ${reviewLog.schedule} is ${schedule}), 0)`;
  const playable = and(
    eq(card.suspended, false),
    eq(card.known, false),
    getThemesOnly() ? inArray(card.songId, db.select({ id: song.id }).from(song).where(isNotNull(song.animethemesThemeId))) : undefined,
    offlinePlayableCondition(),
  );
  const pool = db
    .select({ id: card.id, lastReviewedAt: lastReviewed })
    .from(card)
    .innerJoin(song, eq(card.songId, song.id))
    .innerJoin(artist, eq(song.artistId, artist.id))
    .innerJoin(anime, eq(song.animeId, anime.id))
    .where(and(playable, anyDeckMembers(feeds), studyFilterCondition(filters), notBuried(excludedIds)))
    .all();
  const id = pickPracticeId(pool, recentIds, preferId);
  if (id === undefined) return undefined;
  const asks = categories.map((category) => ({ category, ...db.select(askSelection(category, schedule)).from(card).where(eq(card.id, id)).get()! }));
  return toStudyCard({ id, asks }, schedule);
}

// A best-effort snapshot of the next `limit` due cards after `excludeCardId`,
// for prefetching - not a guarantee, since the real due order can shift once
// the excluded card is actually reviewed (see current-feature.md notes), and
// now also shuffled the same way getNextDueCard is so the prefetch list stays
// consistent with what tends to actually get served next.
export function getUpcomingDueCards(
  scope: StudyScope,
  excludeCardId: number | undefined,
  limit: number,
  includeNewBeyondLimit = false,
  criterion: GradingCriterion = DEFAULT_GRADING_CRITERION,
  filters: StudyFilters | null = null,
  recentIds: readonly number[] = [],
  excludedIds: readonly number[] = [],
): CardWithDetails[] {
  const feeds = feedsFor(scope, criterion);
  const queue = toQueue(listDueItems(feeds, includeNewBeyondLimit, filters, excludedIds)).filter((entry) => entry.id !== excludeCardId);
  // The card being served now is the next one the session will have reviewed.
  const afterServed = excludeCardId !== undefined ? [...recentIds, excludeCardId] : recentIds;
  return orderDueQueue(queue, learningIdsOf(queue), afterServed, limit).map((entry) => toStudyCard(entry, scheduleOf(feeds)));
}

/** How many things are due, which counts a card once for each category of it that is. */
export function getDueCardCount(
  scope: StudyScope,
  includeNewBeyondLimit = false,
  criterion: GradingCriterion = DEFAULT_GRADING_CRITERION,
  filters: StudyFilters | null = null,
  excludedIds: readonly number[] = [],
): number {
  return listDueItems(feedsFor(scope, criterion), includeNewBeyondLimit, filters, excludedIds).length;
}

// How many new cards "Study new cards" would add right now, which is what
// decides whether Study offers it at all.
export function getWithheldNewCount(
  scope: StudyScope,
  criterion: GradingCriterion = DEFAULT_GRADING_CRITERION,
  filters: StudyFilters | null = null,
): number {
  return getDueCardCount(scope, true, criterion, filters) - getDueCardCount(scope, false, criterion, filters);
}

export interface DueCounts {
  new: number;
  /** Seen, and still in the first box. */
  learning: number;
  review: number;
}

export type DueKind = keyof DueCounts;

function dueKindExpr(criterion: GradingCriterion, schedule: ScheduleKey) {
  return sql<DueKind>`case when ${isNewCondition(criterion, schedule)} then 'new' when ${trackBoxExpr(criterion, schedule)} = 1 then 'learning' else 'review' end`;
}

/** One thing a card is asked: a category, and where the card stands on it. */
export interface StudyAsk {
  category: GradingCategory;
  kind: DueKind;
  box: number;
  streak: number;
}

/** A card as Study serves it, with only the categories of it that are due. */
export type StudyCard = CardWithDetails & { asks: StudyAsk[] };

const askSelection = (category: GradingCategory, schedule: ScheduleKey) => ({ kind: dueKindExpr(category, schedule), box: trackBoxExpr(category, schedule), streak: trackStreakExpr(category, schedule) });

function countKinds(items: readonly DueItem[]): DueCounts {
  const counts = { new: 0, learning: 0, review: 0 };
  for (const { kind } of items) counts[kind] += 1;
  return counts;
}

/** What a session would serve right now, split the way Anki splits a deck. */
export function getDueCounts(
  scope: StudyScope,
  criterion: GradingCriterion = DEFAULT_GRADING_CRITERION,
  includeNewBeyondLimit = false,
  filters: StudyFilters | null = null,
  excludedIds: readonly number[] = [],
): DueCounts {
  return countKinds(listDueItems(feedsFor(scope, criterion), includeNewBeyondLimit, filters, excludedIds));
}

/** The same for a deck in My decks, one set of counts for each category it learns. */
export function getDueCountsByCategory(deck: DeckRef, criterion: GradingCriterion): { category: GradingCategory; due: DueCounts }[] {
  const items = listDueItems(listFeeds(criterion, deck), false, null, []);
  return criterionCategories(criterion).map((category) => ({ category, due: countKinds(items.filter((item) => item.category === category)) }));
}

// Learning/mature is a new, documented split (no existing tier concept to
// match): box 1-2 = learning (0-1 day intervals, still forming), box 3-5 =
// mature (3+ day intervals).
export function getCardMaturityBreakdown(): { learning: number; mature: number } {
  const row = db
    .select({
      learning: sql<number>`coalesce(sum(case when ${card.box} < 3 then 1 else 0 end), 0)`,
      mature: sql<number>`coalesce(sum(case when ${card.box} >= 3 then 1 else 0 end), 0)`,
    })
    .from(card)
    .get()!;
  return { learning: Number(row.learning), mature: Number(row.mature) };
}

export function listRecentCards(limit: number): CardWithDetails[] {
  return cardQuery().orderBy(desc(card.createdAt)).limit(limit).all();
}

function validateLocalPath(rawPath: string): { error: string } | { path: string } {
  const normalized = normalize(rawPath.trim());

  if (!isAbsolute(normalized)) {
    return { error: "Local path must be absolute." };
  }
  if (!existsSync(normalized)) {
    return { error: "Local file does not exist." };
  }
  if (!statSync(normalized).isFile()) {
    return { error: "Local path is not a file." };
  }

  if (!isPathWithinLibrary(normalized)) {
    return { error: "Local file must be inside a configured media library folder." };
  }

  return { path: normalized };
}

function hasAnySource(sources: {
  localVideoPath: string | null;
  localAudioPath: string | null;
  animethemesVideoUrl: string | null;
  animethemesAudioUrl: string | null;
}): boolean {
  return Boolean(
    sources.localVideoPath || sources.localAudioPath || sources.animethemesVideoUrl || sources.animethemesAudioUrl,
  );
}

export interface CreateCardInput {
  songId: number;
  localVideoPath?: string | null;
  localAudioPath?: string | null;
  animethemesVideoUrl?: string | null;
  animethemesAudioUrl?: string | null;
}

export type CreateCardResult = { error: string } | { notFound: true } | { card: CardWithDetails };

export function createCard(input: CreateCardInput): CreateCardResult {
  const songRow = db.select().from(song).where(eq(song.id, input.songId)).get();
  if (!songRow) {
    return { notFound: true };
  }

  if (cardExistsForSong(input.songId)) {
    return { error: "A card for this song already exists." };
  }

  let localVideoPath: string | null = null;
  if (input.localVideoPath) {
    const result = validateLocalPath(input.localVideoPath);
    if ("error" in result) return result;
    localVideoPath = result.path;
  }

  let localAudioPath: string | null = null;
  if (input.localAudioPath) {
    const result = validateLocalPath(input.localAudioPath);
    if ("error" in result) return result;
    localAudioPath = result.path;
  }

  const animethemesVideoUrl = input.animethemesVideoUrl ?? null;
  const animethemesAudioUrl = input.animethemesAudioUrl ?? null;

  if (!hasAnySource({ localVideoPath, localAudioPath, animethemesVideoUrl, animethemesAudioUrl })) {
    return { error: "Card needs at least one video or audio source." };
  }

  const inserted = db
    .insert(card)
    .values({ songId: input.songId, localVideoPath, localAudioPath, animethemesVideoUrl, animethemesAudioUrl })
    .returning()
    .get();

  return { card: getCardWithDetails(inserted.id)! };
}

export interface UpdateCardInput {
  id: number;
  localVideoPath?: string | null;
  localAudioPath?: string | null;
  notes?: string | null;
  songTitle?: string;
  themeSlot?: string;
  artistMode?: "rename" | "reassign";
  artistName?: string;
}

export type UpdateCardResult = { error: string } | { notFound: true } | { card: CardWithDetails };

export function updateCard(input: UpdateCardInput): UpdateCardResult {
  const existing = db.select().from(card).where(eq(card.id, input.id)).get();
  if (!existing) {
    return { notFound: true };
  }

  const songRow = db.select().from(song).where(eq(song.id, existing.songId)).get()!;

  const songUpdates: { title?: string; themeSlot?: string } = {};

  if (input.songTitle !== undefined) {
    const trimmed = input.songTitle.trim();
    if (trimmed === "") {
      return { error: "Song title cannot be empty." };
    }
    songUpdates.title = trimmed;
  }

  if (input.themeSlot !== undefined) {
    const trimmed = input.themeSlot.trim();
    if (trimmed === "") {
      return { error: "Theme slot cannot be empty." };
    }
    if (trimmed !== songRow.themeSlot) {
      const collision = db
        .select({ id: song.id })
        .from(song)
        .where(and(eq(song.animeId, songRow.animeId), eq(song.themeSlot, trimmed), ne(song.id, songRow.id)))
        .get();
      if (collision) {
        return { error: "Another song on this anime already uses that theme slot." };
      }
    }
    songUpdates.themeSlot = trimmed;
  }

  if (input.artistMode !== undefined) {
    const trimmedName = (input.artistName ?? "").trim();
    if (trimmedName === "") {
      return { error: "Artist name cannot be empty." };
    }

    if (input.artistMode === "rename") {
      const collision = db
        .select({ id: artist.id })
        .from(artist)
        .where(and(eq(artist.name, trimmedName), ne(artist.id, songRow.artistId)))
        .get();
      if (collision) {
        return { error: "Another artist already has that name - use the reassign mode instead." };
      }
    }
  }

  const updates: { localVideoPath?: string | null; localAudioPath?: string | null; notes?: string | null } = {};
  const clearedLocalPaths: string[] = [];

  if (input.notes !== undefined) {
    const trimmed = input.notes?.trim() ?? "";
    updates.notes = trimmed === "" ? null : trimmed;
  }

  if (input.localVideoPath !== undefined) {
    if (input.localVideoPath === null) {
      updates.localVideoPath = null;
      if (existing.localVideoPath) clearedLocalPaths.push(existing.localVideoPath);
    } else {
      const result = validateLocalPath(input.localVideoPath);
      if ("error" in result) return result;
      updates.localVideoPath = result.path;
    }
  }

  if (input.localAudioPath !== undefined) {
    if (input.localAudioPath === null) {
      updates.localAudioPath = null;
      if (existing.localAudioPath) clearedLocalPaths.push(existing.localAudioPath);
    } else {
      const result = validateLocalPath(input.localAudioPath);
      if ("error" in result) return result;
      updates.localAudioPath = result.path;
    }
  }

  const finalLocalVideo = "localVideoPath" in updates ? updates.localVideoPath! : existing.localVideoPath;
  const finalLocalAudio = "localAudioPath" in updates ? updates.localAudioPath! : existing.localAudioPath;

  if (
    !hasAnySource({
      localVideoPath: finalLocalVideo,
      localAudioPath: finalLocalAudio,
      animethemesVideoUrl: existing.animethemesVideoUrl,
      animethemesAudioUrl: existing.animethemesAudioUrl,
    })
  ) {
    return { error: "Card needs at least one video or audio source." };
  }

  db.transaction(() => {
    if (input.artistMode !== undefined) {
      const name = input.artistName!.trim();
      if (input.artistMode === "rename") {
        db.update(artist).set({ name }).where(eq(artist.id, songRow.artistId)).run();
      } else {
        const targetArtist = getOrCreateArtist(name);
        db.update(song).set({ artistId: targetArtist.id }).where(eq(song.id, songRow.id)).run();
      }
    }
    if (Object.keys(songUpdates).length > 0) {
      db.update(song).set(songUpdates).where(eq(song.id, songRow.id)).run();
    }
    if (Object.keys(updates).length > 0) {
      db.update(card).set(updates).where(eq(card.id, input.id)).run();
    }
  });

  for (const path of clearedLocalPaths) {
    deleteFileIfUnreferenced(path);
  }

  return { card: getCardWithDetails(input.id)! };
}

function deleteFileIfUnreferenced(path: string): void {
  const stillReferenced = db
    .select({ id: card.id })
    .from(card)
    .where(or(eq(card.localVideoPath, path), eq(card.localAudioPath, path)))
    .get();
  if (stillReferenced) return;
  removeFileQuietly(path);
}

function removeFileQuietly(path: string): void {
  try {
    if (existsSync(path)) {
      unlinkSync(path);
    }
  } catch {
    // Best-effort cleanup - a permission error or a file that vanished
    // underneath us just means it stays behind, same as before this feature.
  }
}

export function pathsToRemove(
  candidates: readonly (string | null)[],
  stillReferenced: readonly (string | null)[],
): string[] {
  const kept = new Set(stillReferenced);
  const unique = new Set(candidates.filter((path): path is string => path !== null));
  return [...unique].filter((path) => !kept.has(path));
}

function unreferencedAfterDelete(
  candidates: (string | null)[],
  videoColumn: typeof card.localVideoPath | typeof card.animethemesVideoUrl,
  audioColumn: typeof card.localAudioPath | typeof card.animethemesAudioUrl,
): string[] {
  const values = candidates.filter((value): value is string => value !== null);
  if (values.length === 0) return [];
  const stillReferenced = db
    .select({ video: videoColumn, audio: audioColumn })
    .from(card)
    .where(or(inArray(videoColumn, values), inArray(audioColumn, values)))
    .all()
    .flatMap((row) => [row.video, row.audio]);
  return pathsToRemove(candidates, stillReferenced);
}

export interface DeleteCardsResult {
  deleted: number[];
  notFound: number[];
}

export function deleteCards(ids: readonly number[]): DeleteCardsResult {
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length === 0) return { deleted: [], notFound: [] };

  const existing = db.select().from(card).where(inArray(card.id, uniqueIds)).all();
  const deleted = existing.map((row) => row.id);
  const found = new Set(deleted);
  const notFound = uniqueIds.filter((id) => !found.has(id));
  if (deleted.length === 0) return { deleted, notFound };

  db.delete(card).where(inArray(card.id, deleted)).run();

  // Checked only after every row is gone, so two cards deleted together that
  // share one file or URL don't each see the other as still referencing it.
  const paths = existing.flatMap((row) => [row.localVideoPath, row.localAudioPath]);
  for (const path of unreferencedAfterDelete(paths, card.localVideoPath, card.localAudioPath)) {
    removeFileQuietly(path);
  }

  const urls = existing.flatMap((row) => [row.animethemesVideoUrl, row.animethemesAudioUrl]);
  for (const url of unreferencedAfterDelete(urls, card.animethemesVideoUrl, card.animethemesAudioUrl)) {
    removeCachedStream(url);
  }

  return { deleted, notFound };
}

export function deleteCard(id: number): boolean {
  return deleteCards([id]).deleted.length > 0;
}
