import type { AniListResult } from "./importCandidates";
import type { ImportBatchResult } from "./importAnimeBatch";

export const LIST_THEME_TYPES = [
  { type: "OP", label: "Openings" },
  { type: "ED", label: "Endings" },
  { type: "IN", label: "Inserts" },
] as const;
export type ListThemeType = (typeof LIST_THEME_TYPES)[number]["type"];

/** What an import takes from each show, as POST /api/lookup/import-cards reads it. */
export interface ListSongChoice {
  themeTypes: ListThemeType[];
  skipRepeats: boolean;
  skipVersions: boolean;
}

/** Inserts start ticked only for someone who already has them in their imports. */
export function startingSongChoice(includeInsertSongs: boolean): ListSongChoice {
  return { themeTypes: includeInsertSongs ? ["OP", "ED", "IN"] : ["OP", "ED"], skipRepeats: true, skipVersions: true };
}

export function toggleThemeType(types: readonly ListThemeType[], type: ListThemeType): ListThemeType[] {
  return LIST_THEME_TYPES.map((entry) => entry.type).filter((entry) => (entry === type ? !types.includes(entry) : types.includes(entry)));
}

/** A show after its import: how many cards it gained, or that it failed. */
export type ShowState = { added: number; cards: number } | "failed";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The line under a show's title. */
export function showNote(show: Pick<AniListResult, "titleEnglish" | "titleRomaji" | "cardCount">, state: ShowState | undefined): string {
  const english = show.titleEnglish && show.titleEnglish !== show.titleRomaji ? show.titleEnglish : null;
  if (state === "failed") return "Could not be imported, try again";
  if (state) return state.added ? `Added ${plural(state.added, "card")}` : state.cards ? "Nothing new to add" : "No songs to add";
  return [show.cardCount ? `${plural(show.cardCount, "card")} in your library` : null, english].filter((part) => part !== null).join(" \u00b7 ");
}

export function summarizeListImport(result: ImportBatchResult): string {
  const parts = [`Added ${plural(result.added, "card")} from ${plural(result.done - result.failed, "show")}.`];
  if (result.leftOut) parts.push(result.leftOut === 1 ? "Left out 1 repeat or other version." : `Left out ${result.leftOut} repeats and other versions.`);
  if (result.empty) parts.push(`${plural(result.empty, "show")} had no songs to add.`);
  if (result.failed) parts.push(`${plural(result.failed, "show")} failed and ${result.failed === 1 ? "is" : "are"} still ticked, so you can import again.`);
  if (result.cancelled) parts.push("You stopped it early; the shows not reached are still ticked.");
  return parts.join(" ");
}
