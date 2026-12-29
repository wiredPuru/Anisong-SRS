import type { EndlessPresetSettings } from "./partyEndlessPresets.ts";
import type { PartyQueueItem } from "./partyGame.ts";
import { DEFAULT_TAG_MIN_RANK, EMPTY_STUDY_FILTERS, type StudyFilters } from "./studyFilters.ts";

export type TeamCategory = { kind: "genre" | "tag"; name: string } | { kind: "decade"; from: number };

export interface TeamEventSetup {
  /** Null is a surprise. */
  category: TeamCategory | null;
  songs: number;
  perTeam: number;
}

const LIMITS = { songs: [1, 50], perTeam: [2, 10] } as const;
const FIRST_DECADE = 1960;
const LAST_DECADE = 2020;

export const SURPRISES: readonly TeamCategory[] = [
  { kind: "tag", name: "Isekai" },
  { kind: "tag", name: "School" },
  ...["Romance", "Sports", "Mecha", "Music", "Horror", "Comedy"].map((name) => ({ kind: "genre" as const, name })),
  ...[1990, 2000, 2010, 2020].map((from) => ({ kind: "decade" as const, from })),
];

export const categoryLabel = (category: TeamCategory) => (category.kind === "decade" ? `${category.from}s` : category.name);

export function parseTeamEventSetup(raw: unknown): TeamEventSetup | { error: string } {
  if (typeof raw !== "object" || raw === null) return { error: "setup must be an object" };
  const given = raw as Record<string, unknown>;
  const numbers = { songs: 0, perTeam: 0 };
  for (const key of ["songs", "perTeam"] as const) {
    const value = given[key];
    if (typeof value !== "number" || !Number.isFinite(value)) return { error: `${key} must be a number` };
    numbers[key] = Math.round(Math.min(LIMITS[key][1], Math.max(LIMITS[key][0], value)));
  }
  if (given.category === null) return { category: null, ...numbers };
  const { kind, name, from } = (given.category ?? {}) as Record<string, unknown>;
  if (kind === "decade") {
    if (!Number.isInteger(from) || (from as number) % 10 !== 0 || (from as number) < FIRST_DECADE || (from as number) > LAST_DECADE) return { error: "from must be a decade" };
    return { category: { kind, from: from as number }, ...numbers };
  }
  if (kind !== "genre" && kind !== "tag") return { error: "category must be a genre, a tag, a decade, or null" };
  if (typeof name !== "string" || !name.trim() || name.length > 100) return { error: "name must be 1-100 characters" };
  return { category: { kind, name: name.trim() }, ...numbers };
}

/** The category takes the place of the genres, tags and years picked for endless; everything else still counts. */
export function categoryFilters(filters: StudyFilters | null, category: TeamCategory): StudyFilters {
  const base: StudyFilters = {
    ...(filters ?? EMPTY_STUDY_FILTERS),
    yearMin: null, yearMax: null, seasons: [], genresInclude: [], genresExclude: [], tagsInclude: [], tagsExclude: [], tagMinRank: DEFAULT_TAG_MIN_RANK,
  };
  if (category.kind === "decade") return { ...base, yearMin: category.from, yearMax: category.from + 9 };
  return category.kind === "genre" ? { ...base, genresInclude: [category.name] } : { ...base, tagsInclude: [category.name] };
}

export type FindSongs = (setup: { titles: number; songs: EndlessPresetSettings }, onFound: (total: number) => boolean) => Promise<PartyQueueItem[]>;

interface Found {
  category: TeamCategory;
  songs: PartyQueueItem[];
}

/**
 * The event's songs, one per show. A surprise tries categories in random order
 * until one has enough, the last event's going last. `onFound` hears the count
 * so far, and answers whether the songs are still wanted.
 */
export async function findTeamSongs(
  setup: Pick<TeamEventSetup, "category" | "songs">,
  choices: EndlessPresetSettings,
  find: FindSongs,
  onFound: (total: number) => boolean,
  { lastLabel = null, random = Math.random }: { lastLabel?: string | null; random?: () => number } = {},
): Promise<Found | null> {
  const lookIn = async (category: TeamCategory): Promise<Found> => {
    const settings = { ...choices, filters: categoryFilters(choices.filters, category) };
    return { category, songs: await find({ titles: setup.songs, songs: settings }, onFound) };
  };
  if (setup.category) return lookIn(setup.category);
  const order = SURPRISES.map((category) => ({ category, at: random() + (categoryLabel(category) === lastLabel ? 1 : 0) })).sort((a, b) => a.at - b.at);
  for (const { category } of order) {
    const found = await lookIn(category);
    if (found.songs.length >= setup.songs) return found;
    if (!onFound(0)) return null;
  }
  return null;
}
