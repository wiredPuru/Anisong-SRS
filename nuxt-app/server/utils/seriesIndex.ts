import { seriesKey } from "./seriesName.ts";

const SIDE_STORY = /\s+(?:movie|ova|ona|specials?)(?=[\s:]|$).*$/i;

/** One key for a series going by titles alone, its movies and specials included. */
export const titleSeries = (title: string): string => seriesKey(title.replace(SIDE_STORY, ""));

export interface SeriesIndex {
  /** Puts shows whose titles share a series name together, for when a lookup fails. */
  addTitle(aniListId: number, title: string): void;
  add(aniListId: number, related: readonly number[]): void;
  /** Its own related shows have been looked up, as opposed to only being named by another show. */
  knows(aniListId: number): boolean;
  /** The same number for every show of a series; a show nothing is known about is its own series. */
  keyOf(aniListId: number): number;
  /** Related shows that have not been looked up themselves. */
  unknownRelated(aniListIds: readonly number[]): number[];
}

export function createSeriesIndex(): SeriesIndex {
  const parent = new Map<number, number>();
  const titled = new Set<number>();
  const byName = new Map<string, number>();
  const links = new Map<number, readonly number[]>();

  function root(id: number): number {
    let top = id;
    while ((parent.get(top) ?? top) !== top) top = parent.get(top)!;
    for (let at = id; at !== top; ) {
      const next = parent.get(at)!;
      parent.set(at, top);
      at = next;
    }
    return top;
  }

  function join(a: number, b: number): void {
    const [low, high] = [root(a), root(b)].sort((x, y) => x - y) as [number, number];
    parent.set(high, low);
  }

  return {
    addTitle(aniListId, title) {
      if (titled.has(aniListId)) return;
      titled.add(aniListId);
      const name = titleSeries(title);
      const other = byName.get(name);
      if (other === undefined) byName.set(name, aniListId);
      else join(aniListId, other);
    },
    add(aniListId, related) {
      links.set(aniListId, related);
      for (const other of related) join(aniListId, other);
    },
    knows: (aniListId) => links.has(aniListId),
    keyOf: root,
    unknownRelated: (aniListIds) => [...new Set(aniListIds.flatMap((id) => links.get(id) ?? []))].filter((id) => !links.has(id)),
  };
}
