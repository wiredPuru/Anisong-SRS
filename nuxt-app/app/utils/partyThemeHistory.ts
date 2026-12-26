import type { PartyHistoryShow, PartyThemeVersion } from "~/composables/usePartyDisplay";
import { formatThemeSlotLabel } from "./themeSlotAnswer";

/** "eps 1-47", or "v1 eps 1-47, v2 ep 1000" when the theme changed along the way. */
export function versionsLabel(versions: readonly PartyThemeVersion[]): string {
  const episodes = (value: string | null) => (value ? `${/^\d+$/.test(value) ? "ep" : "eps"} ${value}` : "");
  if (versions.length < 2) return episodes(versions[0]?.episodes ?? null);
  return versions.map((entry, i) => [`v${entry.version ?? i + 1}`, episodes(entry.episodes)].filter(Boolean).join(" ")).join(", ");
}

/** Where else the current song was used: "OP7", or "OP1 of Other Season" outside its own show. */
export function otherUseLabels(shows: readonly PartyHistoryShow[]): string[] {
  return shows.flatMap((show) =>
    show.themes
      .filter((theme) => theme.match === "same")
      .map((theme) => (show.current ? formatThemeSlotLabel(theme.slot) : `${formatThemeSlotLabel(theme.slot)} of ${show.title}`)),
  );
}

export function splitHistory(shows: readonly PartyHistoryShow[]): { id: "current" | "other"; label: string; shows: PartyHistoryShow[] }[] {
  const current = shows.filter((show) => show.current);
  const other = shows.filter((show) => !show.current);
  return [
    ...(current.length ? [{ id: "current" as const, label: "This show's openings and endings", shows: current }] : []),
    ...(other.length ? [{ id: "other" as const, label: `Other seasons and films (${other.length})`, shows: other }] : []),
  ];
}
