import { extendsName, seriesTitle } from "./seriesName.ts";
import { titleSeries } from "./seriesIndex.ts";

export interface FranchiseShow {
  aniListId: number;
  romaji: string;
  english: string;
}

const LANGUAGES = ["romaji", "english"] as const;

function shareName(a: FranchiseShow, b: FranchiseShow): boolean {
  return LANGUAGES.some((language) => {
    const [one, other] = [a[language], b[language]];
    return Boolean(one && other) && (titleSeries(one) === titleSeries(other) || extendsName(one, other) || extendsName(other, one));
  });
}

/** The oldest show's name, going by its id, unless another is the plain form of it. */
function nameOf(shows: FranchiseShow[]): string {
  const oldestFirst = [...shows].sort((a, b) => a.aniListId - b.aniListId);
  return oldestFirst.map(({ english, romaji }) => seriesTitle(english || romaji)).reduce((best, name) => (extendsName(best, name) ? name : best));
}

/** Merges the groups a show shares a name with, so seasons meet through the one between them. */
function groupByName(shows: FranchiseShow[]): FranchiseShow[][] {
  let groups: FranchiseShow[][] = [];
  for (const show of shows) {
    const same = groups.filter((group) => group.some((other) => shareName(show, other)));
    groups = [...groups.filter((group) => !same.includes(group)), [...same.flat(), show]];
  }
  return groups;
}

/**
 * What to call each show's whole series, by AniList id: the same name for every
 * season, film and sequel. Shows belong together when AniList links them and
 * they share a name, so Naruto Shippuden goes with Naruto but Boruto stands
 * alone. Where AniList has not been asked, the name alone has to do.
 */
export function franchiseNames(shows: FranchiseShow[], familyOf: (aniListId: number) => number | null): Map<number, string> {
  const families = new Map<number, FranchiseShow[]>();
  const unasked: FranchiseShow[] = [];
  for (const show of new Map(shows.map((entry) => [entry.aniListId, entry])).values()) {
    const family = familyOf(show.aniListId);
    if (family === null) unasked.push(show);
    else families.set(family, [...(families.get(family) ?? []), show]);
  }
  const groups = [...families.values()].flatMap(groupByName);
  const alike = new Map(groups.flatMap((group) => group.map((show) => [titleSeries(show.romaji), group] as const)));
  for (const show of unasked) {
    const key = titleSeries(show.romaji);
    const group = alike.get(key) ?? [];
    if (!group.length) groups.push(group);
    group.push(show);
    alike.set(key, group);
  }
  // Two series called the same would be two cards nobody could tell apart.
  const names = new Map<string, string>();
  return new Map(groups.flatMap((group) => {
    const name = nameOf(group);
    const shared = names.get(name.toLowerCase()) ?? name;
    names.set(name.toLowerCase(), shared);
    return group.map(({ aniListId }) => [aniListId, shared] as const);
  }));
}
