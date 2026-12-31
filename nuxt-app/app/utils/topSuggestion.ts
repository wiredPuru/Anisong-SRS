import { normalizeSongTitle } from "./songAnswer";

export const ENTER_PICKS_TOP_STORAGE_KEY = "gaqSrs:enterPicksTop";

/** The suggestion typed out in full (by any of its names), or -1. */
export function exactSuggestion(typed: string, names: readonly (string | null)[][]): number {
  const answer = normalizeSongTitle(typed);
  if (!answer) return -1;
  return names.findIndex((entry) => entry.some((name) => name && normalizeSongTitle(name) === answer));
}

/** The suggestion to highlight for Enter: the first one, or none (-1) when a full name is already typed. */
export function topSuggestion(typed: string, names: readonly (string | null)[][]): number {
  if (!names.length || !normalizeSongTitle(typed) || exactSuggestion(typed, names) !== -1) return -1;
  return 0;
}
