import { tickedTiers, type DifficultyWeights } from "./difficultyMix.ts";
import { inBand, libraryTier, pickEndlessSongs, type EndlessCandidate, type PopularityCutoffs } from "./partyEndless.ts";
import type { PartyQueueItem } from "./partyGame.ts";
import { shuffled } from "./partyTeamDraw.ts";
import type { ThemeMix } from "./themeMix.ts";

type Song = Pick<PartyQueueItem, "cardId" | "aniListId" | "answer">;
const seriesOf = ({ series, animeId }: EndlessCandidate) => series ?? animeId;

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

/** Up to `count` songs from the library, each from a different series, and only from the ticked difficulties. */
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
    // An endless batch may bring a series back after a while.
    const shows = new Map(left.map((candidate) => [candidate.cardId, seriesOf(candidate)]));
    const cardIds = batch.cardIds.filter((id, at, ids) => ids.findIndex((other) => shows.get(other) === shows.get(id)) === at);
    const songs = resolve(cardIds);
    const tried = new Set(cardIds);
    const playable = new Set(songs.map((song) => song.cardId));
    // A series whose pick has no clip gets another chance with its other songs.
    const done = new Set(left.filter((candidate) => playable.has(candidate.cardId)).map(seriesOf));
    left = left.filter((candidate) => !tried.has(candidate.cardId) && !done.has(seriesOf(candidate)));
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
/** More patience while new songs come from series already picked: only once those are gone are more shows looked up. */
const REPEAT_ROUNDS = 15;

/** Up to `count` online songs, each from a different series by `seriesNames`, which can learn more with each round. `onFound` hears the total after each round. */
export async function pickCatalogShows<T extends Song>(
  count: number,
  fetchRound: (seen: ReadonlySet<number>, count: number) => Promise<CatalogRound<T>>,
  seriesNames: (songs: T[]) => string[],
  onFound: (total: number) => boolean,
): Promise<T[]> {
  const seen = new Set<number>();
  let picked: T[] = [];
  let empty = 0;
  let repeats = 0;
  while (picked.length < count && empty < EMPTY_ROUNDS && repeats < REPEAT_ROUNDS) {
    const { songs, done } = await fetchRound(seen, CATALOG_ROUND);
    const before = picked.length;
    const heard = seen.size;
    for (const song of songs) seen.add(-song.cardId);
    const all = [...picked, ...songs];
    const names = seriesNames(all);
    picked = all.filter((_, at) => names.indexOf(names[at]!) === at).slice(0, count);
    empty = seen.size > heard ? 0 : empty + 1;
    repeats = picked.length > before ? 0 : repeats + 1;
    if (!onFound(picked.length) || done) break;
  }
  return picked;
}

/** At most `limit` songs, one from each bag in turn, so a small bag gives all it has and the rest share what is left. Which songs, and who gives the odd ones, is random. */
export function evenShare<T>(bags: readonly (readonly T[])[], limit: number, random: () => number = Math.random): T[] {
  const turns = shuffled(bags, random).map((bag) => shuffled(bag, random));
  const longest = Math.max(0, ...turns.map((bag) => bag.length));
  const inTurn = Array.from({ length: longest }, (_, at) => turns.flatMap((bag) => bag.slice(at, at + 1))).flat();
  return inTurn.slice(0, limit);
}
