import { tickedTiers, type DifficultyWeights } from "./difficultyMix.ts";
import { inBand, libraryTier, pickEndlessSongs, type EndlessCandidate, type PopularityCutoffs } from "./partyEndless.ts";
import type { PartyQueueItem } from "./partyGame.ts";
import type { ThemeMix } from "./themeMix.ts";

type Song = Pick<PartyQueueItem, "cardId" | "aniListId" | "answer">;

/** One show per box, whichever provider named it. */
const showOf = ({ aniListId, answer }: Song) => (aniListId === undefined ? answer.animeTitleRomaji.toLocaleLowerCase() : String(aniListId));

interface LibraryPick<T> {
  candidates: EndlessCandidate[];
  difficulties: DifficultyWeights | null;
  cutoffs: PopularityCutoffs;
  downloadedOnly: boolean;
  mix: ThemeMix | null;
  count: number;
  /** The cards that have a clip to play, ready for a queue. */
  resolve: (cardIds: number[]) => T[];
  random?: () => number;
}

/** Up to `count` songs from the library, each from a different show, and only from the ticked difficulties. */
export function pickLibraryShows<T extends Song>({ candidates, count, resolve, ...options }: LibraryPick<T>): T[] {
  const ticked = options.difficulties ? tickedTiers(options.difficulties) : [];
  // An endless queue borrows from other difficulties rather than stop; a box simply holds fewer cards.
  let left = candidates.filter(({ popularity }) =>
    ticked.length > 1 ? ticked.includes(libraryTier(popularity, options.cutoffs)) : ticked.length === 0 || inBand(ticked[0]!, popularity, options.cutoffs),
  );
  const picked: T[] = [];
  while (picked.length < count) {
    const batch = pickEndlessSongs({ ...options, candidates: left, queue: [], count: count - picked.length });
    if (!batch.cardIds.length) break;
    // An endless batch may bring a show back after a while.
    const shows = new Map(left.map((candidate) => [candidate.cardId, candidate.animeId]));
    const cardIds = batch.cardIds.filter((id, at, ids) => ids.findIndex((other) => shows.get(other) === shows.get(id)) === at);
    const songs = resolve(cardIds);
    const tried = new Set(cardIds);
    const playable = new Set(songs.map((song) => song.cardId));
    // A show whose pick has no clip gets another chance with its other songs.
    const done = new Set(left.filter((candidate) => playable.has(candidate.cardId)).map((candidate) => candidate.animeId));
    left = left.filter((candidate) => !tried.has(candidate.cardId) && !done.has(candidate.animeId));
    picked.push(...songs);
  }
  return picked.slice(0, count);
}

export interface CatalogRound<T> {
  songs: T[];
  /** Nothing more will come, however often it is asked. */
  done: boolean;
}

const CATALOG_ROUND = 25;
/** Rounds in a row with no new song before the catalog counts as used up. */
const EMPTY_ROUNDS = 3;
/** More patience while new songs come from shows already picked: only once those are gone are more shows looked up. */
const REPEAT_ROUNDS = 15;

/** Up to `count` online songs, each from a different show. `onFound` hears the total after each round. */
export async function pickCatalogShows<T extends Song>(
  count: number,
  fetchRound: (seen: ReadonlySet<number>, count: number) => Promise<CatalogRound<T>>,
  onFound: (total: number) => boolean,
): Promise<T[]> {
  const seen = new Set<number>();
  const byShow = new Map<string, T>();
  let empty = 0;
  let repeats = 0;
  while (byShow.size < count && empty < EMPTY_ROUNDS && repeats < REPEAT_ROUNDS) {
    const { songs, done } = await fetchRound(seen, CATALOG_ROUND);
    const before = byShow.size;
    const heard = seen.size;
    for (const song of songs) {
      seen.add(-song.cardId);
      const show = showOf(song);
      if (byShow.size < count && !byShow.has(show)) byShow.set(show, song);
    }
    empty = seen.size > heard ? 0 : empty + 1;
    repeats = byShow.size > before ? 0 : repeats + 1;
    if (!onFound(byShow.size) || done) break;
  }
  return [...byShow.values()];
}
