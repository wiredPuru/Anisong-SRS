import type { PartyHistoryShow, PartyHistoryTheme } from "./partyThemeHistory.ts";
import { seriesKey } from "./seriesName.ts";
import { titleKey } from "./textMatch.ts";

/** What a slot such as OP1 leaves out. */
export interface PartyThemeNote {
  /** Its number counting the show's earlier seasons too; null when that is the same number or not known. */
  overall: number | null;
  /** How many versions of the theme aired. */
  versions: number;
}

/** A plain numbered slot; "ED1-EN" and inserts are left out of the count. */
function plainSlot(slot: string): { kind: string; number: number } | null {
  const match = /^(OP|ED)(\d*)$/.exec(slot);
  return match ? { kind: match[1]!, number: Number(match[2] || 1) } : null;
}

function overallNumber(shows: readonly PartyHistoryShow[], current: PartyHistoryShow, playing: PartyHistoryTheme): number | null {
  const slot = plainSlot(playing.slot);
  if (!slot || current.year === null) return null;
  const numbered = (show: PartyHistoryShow) => show.themes.flatMap((theme) => {
    const at = plainSlot(theme.slot);
    return at?.kind === slot.kind ? [{ number: at.number, title: titleKey(theme.song) ?? theme.slot }] : [];
  });
  // Some shows are already numbered on from the season before.
  if (Math.min(...numbered(current).map(({ number }) => number)) > 1) return null;
  const series = seriesKey(current.title);
  const earlier = shows
    .filter((show) => show !== current && show.year !== null && seriesKey(show.title) === series)
    .filter((show) => show.year! < current.year! || (show.year === current.year && (show.aniListId ?? 0) < (current.aniListId ?? 0)))
    .sort((a, b) => a.year! - b.year! || (a.aniListId ?? 0) - (b.aniListId ?? 0));
  const heard = new Set<string>();
  let before = 0;
  for (const show of earlier) {
    // A special that reuses a season's opening does not count it twice.
    const fresh = numbered(show).filter(({ title }) => !heard.has(title));
    before += new Set(fresh.map(({ number }) => number)).size;
    for (const { title } of fresh) heard.add(title);
  }
  return before ? before + slot.number : null;
}

/** Null until the show's openings and endings are known, or when there is nothing to add. */
export function themeNote(shows: readonly PartyHistoryShow[] | null): PartyThemeNote | null {
  const current = shows?.find((show) => show.current);
  const playing = current?.themes.find((theme) => theme.match === "playing");
  if (!shows || !current || !playing) return null;
  const note = { overall: overallNumber(shows, current, playing), versions: Math.max(1, playing.versions.length) };
  return note.overall === null && note.versions === 1 ? null : note;
}
