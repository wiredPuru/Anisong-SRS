import type { TypedAnswerCategories } from "./typedAnswerCategories";

// Client copy of server/utils/gradingCriterion.ts's list (F-09), same order.
export const GRADING_CATEGORIES = ["title", "song", "slot", "artist"] as const;
export type GradingCategory = (typeof GRADING_CATEGORIES)[number];

export const GRADING_CRITERIA = [
  "title",
  "song",
  "slot",
  "artist",
  "title+song",
  "title+slot",
  "title+artist",
  "song+slot",
  "song+artist",
  "slot+artist",
  "title+song+slot",
  "title+song+artist",
  "title+slot+artist",
  "song+slot+artist",
  "title+song+slot+artist",
] as const;
export type GradingCriterion = (typeof GRADING_CRITERIA)[number];

export function criterionCategories(criterion: GradingCriterion): GradingCategory[] {
  return criterion.split("+") as GradingCategory[];
}

/** The canonical criterion for a set of categories, or null when it is empty. */
export function buildCriterion(categories: Iterable<GradingCategory>): GradingCriterion | null {
  const chosen = new Set(categories);
  const joined = GRADING_CATEGORIES.filter((category) => chosen.has(category)).join("+");
  return (GRADING_CRITERIA as readonly string[]).includes(joined) ? (joined as GradingCriterion) : null;
}

/** The categories after ticking or unticking one. */
export function toggleGradingCategory(checked: readonly GradingCategory[], category: GradingCategory): GradingCategory[] {
  const next = new Set(checked);
  if (!next.delete(category)) next.add(category);
  return GRADING_CATEGORIES.filter((entry) => next.has(entry));
}

export interface RequiredCategories {
  anime: boolean;
  songName: boolean;
  themeSlot: boolean;
  artist: boolean;
}

export function requiredCategories(criterion: GradingCriterion): RequiredCategories {
  const categories = criterionCategories(criterion);
  return {
    anime: categories.includes("title"),
    songName: categories.includes("song"),
    themeSlot: categories.includes("slot"),
    artist: categories.includes("artist"),
  };
}

export type CategoryLock = "none" | "deck" | "anime";

/**
 * Who decides a typed round's categories. A deck graded on anything but the
 * title decides all of them ("deck"); one graded on the title always asks the
 * anime ("anime"). Study all is the player's own choice, even when switching
 * Anime name off has moved the session onto another track.
 */
export function categoryLock(scopeType: "all" | "artist" | "anime" | "created" | null, criterion: GradingCriterion): CategoryLock {
  if (scopeType === null || scopeType === "all") return "none";
  return criterion === "title" ? "anime" : "deck";
}

/**
 * Which answer boxes a typed round shows. Only a session graded on the anime
 * title alone offers the optional Song name, OP/ED and Artist bonuses; any
 * other asks exactly what this card is due for, whatever the stored preference.
 */
export function visibleAnswerCategories(criterion: GradingCriterion, asked: GradingCriterion, stored: TypedAnswerCategories): TypedAnswerCategories {
  if (criterion === "title") return { ...stored };
  const required = requiredCategories(asked);
  return { anime: required.anime, themeSlot: required.themeSlot, songName: required.songName, artist: required.artist };
}

export type RoundResults = Partial<Record<GradingCategory, "pass" | "fail">>;

/**
 * How each thing asked was answered in a typed round. `anime` is null when it
 * was not asked or was given up; the others are null when left blank, which
 * counts as a miss. Every category is learned on its own, so each gets its own
 * result and one that was not asked gets none.
 */
export function gradeTypedRound(
  asked: GradingCriterion,
  answers: { anime: "pass" | "fail" | null; song: boolean | null; themeSlot: boolean | null; artist: boolean | null },
): RoundResults {
  const right: Record<GradingCategory, boolean> = {
    title: answers.anime === "pass",
    song: answers.song === true,
    slot: answers.themeSlot === true,
    artist: answers.artist === true,
  };
  return Object.fromEntries(criterionCategories(asked).map((category) => [category, right[category] ? "pass" : "fail"]));
}

/** A round counts as right only when everything asked was. */
export function overallResult(results: RoundResults): "pass" | "fail" {
  return Object.values(results).includes("fail") ? "fail" : "pass";
}

/** The parts of a round that were missed, in the usual order. */
export function missedCategories(results: RoundResults): GradingCategory[] {
  return GRADING_CATEGORIES.filter((category) => results[category] === "fail");
}

const CATEGORY_COPY: Record<GradingCategory, { solo: string; short: string; spoken: string }> = {
  title: { solo: "Anime title", short: "anime", spoken: "the anime" },
  song: { solo: "Song name", short: "song", spoken: "the song name" },
  slot: { solo: "OP/ED number", short: "OP/ED", spoken: "the OP/ED number" },
  artist: { solo: "Artist", short: "artist", spoken: "the artist" },
};

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function spokenList(items: string[]): string {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/**
 * How a set of categories is named: `chip` for a deck's grading, `prompt` for
 * manual Pass/Fail, `track` beside the info panel's learning count, and
 * `spoken` as a phrase for running text ("the anime and the song name").
 */
export function describeCriterion(criterion: GradingCriterion): { chip: string; prompt: string; track: string; spoken: string } {
  const copy = criterionCategories(criterion).map((category) => CATEGORY_COPY[category]);
  const combined = capitalize(copy.map((c) => c.short).join(" + "));
  const solo = copy.length === 1 ? copy[0]! : null;
  const spoken = spokenList(copy.map((c) => c.spoken));
  return {
    chip: solo ? solo.solo : combined,
    prompt: `Grade yourself on ${spoken}`,
    track: solo ? capitalize(solo.short) : combined,
    spoken,
  };
}

/**
 * Said before a deck starts a schedule of its own: the parts another version of
 * it is already using carry on instead. Null when there are none.
 */
export function keptProgressNote(criterion: GradingCriterion, inUse: readonly GradingCategory[]): { note: string; everything: boolean } | null {
  if (inUse.length === 0) return null;
  const names = capitalize(spokenList(inUse.map((category) => CATEGORY_COPY[category].spoken)));
  const keeps = inUse.length === 1 ? "keeps its progress" : "keep their progress";
  return { note: `${names} ${keeps}, because another version of this deck is using it.`, everything: inUse.length === criterionCategories(criterion).length };
}
