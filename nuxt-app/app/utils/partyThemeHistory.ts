import type { PartyHistoryShow, PartyHistoryTheme, PartyThemeVersion } from "~/composables/usePartyDisplay";
import { formatThemeSlotLabel } from "./themeSlotAnswer";

/** A history row as the host asks for it to be queued. */
export interface PartyHistoryAdd {
  aniListId: number;
  slot: string;
  song: string;
  version: number | null;
  exactSlot: boolean;
}

/** Names a row wherever the list is shown; null when the song cannot be looked up. */
export function historyRowKey(show: PartyHistoryShow, theme: PartyHistoryTheme): string | null {
  return show.aniListId === null ? null : `${show.aniListId}:${theme.slot}:${theme.song}`;
}

/** "eps 1-47", or "v1 eps 1-47, v2 ep 1000" when the theme changed along the way. */
export function versionsLabel(versions: readonly PartyThemeVersion[]): string {
  const episodes = (value: string | null) => (value ? `${/^\d+$/.test(value) ? "ep" : "eps"} ${value}` : "");
  if (versions.length < 2) return episodes(versions[0]?.episodes ?? null);
  return versions.map((entry, i) => [`v${entry.version ?? i + 1}`, episodes(entry.episodes)].filter(Boolean).join(" ")).join(", ");
}

/** The versions a host can pick between; none when the theme never changed. */
export function versionChoices(versions: readonly PartyThemeVersion[]): { value: number; label: string }[] {
  if (versions.length < 2) return [];
  return versions.map((entry, i) => ({ value: entry.version ?? i + 1, label: `v${entry.version ?? i + 1}` }));
}

/** Where else the current song was used: "OP7", or "OP1 of Other Season" outside its own show. */
export function otherUseLabels(shows: readonly PartyHistoryShow[]): string[] {
  return shows.flatMap((show) =>
    show.themes
      .filter((theme) => theme.match === "same")
      .map((theme) => (show.current ? formatThemeSlotLabel(theme.slot) : `${formatThemeSlotLabel(theme.slot)} of ${show.title}`)),
  );
}

/** Other seasons start folded only when there are too many themes to take in. */
const OPEN_THEMES = 30;

export function splitHistory(shows: readonly PartyHistoryShow[]): { id: "current" | "other"; label: string; open: boolean; shows: PartyHistoryShow[] }[] {
  const current = shows.filter((show) => show.current);
  const other = shows.filter((show) => !show.current);
  return [
    ...(current.length ? [{ id: "current" as const, label: `${current[0]!.title} openings and endings`, open: true, shows: current }] : []),
    ...(other.length ? [{ id: "other" as const, label: `Other seasons and films (${other.length})`, open: other.flatMap((show) => show.themes).length <= OPEN_THEMES, shows: other }] : []),
  ];
}
