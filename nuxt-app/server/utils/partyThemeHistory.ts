import { titleKey } from "./textMatch.ts";

export interface PartyThemeVersion {
  version: number | null;
  episodes: string | null;
}

/** One show's themes as a provider (or the library) lists them. */
export interface SeriesShow {
  aniListIds: number[];
  title: string;
  year: number | null;
  themes: { slot: string; titles: string[]; artist: string; versions: PartyThemeVersion[] }[];
}

export interface PartyHistoryTheme {
  slot: string;
  song: string;
  artist: string;
  versions: PartyThemeVersion[];
  /** "playing" is the current song's own entry; "same" is the same song used elsewhere. */
  match: "playing" | "same" | null;
  /** The show uses this title more than once, or this is a dub or special cut, so the title alone does not say which row it is. */
  slotMatters: boolean;
}

export interface PartyHistoryShow {
  /** Null when only the song itself is known. */
  aniListId: number | null;
  title: string;
  year: number | null;
  /** The show the current song is from, as opposed to another season or film. */
  current: boolean;
  themes: PartyHistoryTheme[];
}

/** A show AniList relates to the one asked about, which comes first. */
export interface FamilyMember {
  aniListId: number;
  malId: number | null;
  title: string;
  year: number | null;
}

/** The related shows nothing has listed themes for yet. */
export function missingFamily(shows: readonly SeriesShow[], family: readonly FamilyMember[]): FamilyMember[] {
  const known = new Set(shows.filter((show) => show.themes.length).flatMap((show) => show.aniListIds));
  return family.filter((member) => !known.has(member.aniListId));
}

/** Adds the missing shows that turn out to have openings or endings, replacing any empty entry for them. */
export function addMissingShows(
  shows: readonly SeriesShow[],
  missing: readonly FamilyMember[],
  songs: readonly { aniListId: number | null; slot: string | null; title: string; artist: string }[],
): SeriesShow[] {
  const added = missing.flatMap((member): SeriesShow[] => {
    const themes = new Map<string, SeriesShow["themes"][number]>();
    for (const song of songs) {
      if (song.aniListId !== member.aniListId || !song.slot) continue;
      // A rebroadcast repeats a slot with the same song; a different song is its own row.
      const key = `${song.slot}:${titleKey(song.title) ?? song.title}`;
      if (!themes.has(key)) themes.set(key, { slot: song.slot, titles: [song.title], artist: song.artist, versions: [] });
    }
    return themes.size ? [{ aniListIds: [member.aniListId], title: member.title, year: member.year, themes: [...themes.values()] }] : [];
  });
  const replaced = new Set(added.flatMap((show) => show.aniListIds));
  return [...shows.filter((show) => show.themes.length || !show.aniListIds.some((id) => replaced.has(id))), ...added];
}

/** One row of the history, as the host asks to queue it. */
export interface HistoryPick {
  aniListId: number;
  slot: string;
  song: string;
  /** A particular version of the theme, which only AnimeThemes can play. */
  version: number | null;
  /** Take only the entry in this very slot (see PartyHistoryTheme.slotMatters). */
  exactSlot: boolean;
}

/**
 * The entry that is the picked song. Titles decide, since the providers number
 * slots differently; the slot only settles which of several uses was meant.
 */
export function matchHistoryPick<T>(entries: readonly T[], pick: Pick<HistoryPick, "slot" | "song" | "exactSlot">, read: (entry: T) => { slot: string | null; titles: (string | null)[] }): T | undefined {
  const key = titleKey(pick.song);
  if (!key) return undefined;
  const same = entries.filter((entry) => read(entry).titles.some((title) => titleKey(title) === key));
  return same.find((entry) => read(entry).slot === pick.slot) ?? (pick.exactSlot ? undefined : same[0]);
}

interface CurrentSong {
  aniListId: number | null;
  animeTitle: string;
  songTitle: string;
  artistName: string;
  themeSlot: string;
}

/**
 * Every opening and ending of the song's show and its other seasons, with the
 * current song marked wherever it was used. Songs pair on title, because the
 * providers do not number slots the same way.
 */
export function buildThemeHistory(shows: readonly SeriesShow[], song: CurrentSong): PartyHistoryShow[] {
  const key = titleKey(song.songTitle);
  const history = shows
    .map((show): PartyHistoryShow => {
      const current = song.aniListId !== null && show.aniListIds.includes(song.aniListId);
      const shares = (a: string[], b: string[]) => a.some((title) => b.some((other) => titleKey(title) !== null && titleKey(title) === titleKey(other)));
      const themes = show.themes
        .map((theme): PartyHistoryTheme => ({
          slot: theme.slot,
          song: theme.titles[0] ?? "",
          artist: theme.artist,
          versions: theme.versions,
          match: key !== null && theme.titles.some((title) => titleKey(title) === key) ? "same" : null,
          slotMatters: theme.slot.includes("-") || show.themes.some((other) => other !== theme && shares(other.titles, theme.titles)),
        }))
        .sort((a, b) => slotKind(a.slot) - slotKind(b.slot) || slotNumber(a.slot) - slotNumber(b.slot));
      if (current) markPlaying(themes, song);
      return { aniListId: current ? song.aniListId : (show.aniListIds[0] ?? null), title: show.title, year: show.year, current, themes };
    })
    .filter((show) => show.themes.length || show.current);

  if (!history.some((show) => show.current)) {
    history.push({ aniListId: song.aniListId, title: song.animeTitle, year: null, current: true, themes: [playingEntry(song)] });
  }
  return history.sort((a, b) => Number(b.current) - Number(a.current) || (a.year ?? Infinity) - (b.year ?? Infinity) || a.title.localeCompare(b.title));
}

const slotKind = (slot: string) => (slot.startsWith("OP") ? 0 : slot.startsWith("ED") ? 1 : 2);
const slotNumber = (slot: string) => Number(/\d+/.exec(slot)?.[0] ?? 0);

const playingEntry = (song: CurrentSong): PartyHistoryTheme => ({
  slot: song.themeSlot,
  song: song.songTitle,
  artist: song.artistName,
  versions: [],
  match: "playing",
  slotMatters: false,
});

function markPlaying(themes: PartyHistoryTheme[], song: CurrentSong): void {
  const same = themes.filter((theme) => theme.match === "same");
  const playing = same.find((theme) => theme.slot === song.themeSlot) ?? (same.length === 1 ? same[0] : undefined);
  if (playing) {
    playing.match = "playing";
    // Providers credit a duo or a group differently; the row agrees with the reveal card.
    if (song.artistName && song.artistName !== "Unknown Artist") playing.artist = song.artistName;
  }
  // Nothing by that title: the provider spells it differently, or lacks it.
  else if (!same.length) themes.unshift(playingEntry(song));
}

/** Only where the song was used besides the entry playing, for the display's reveal card. */
export function otherUses(history: readonly PartyHistoryShow[] | null): PartyHistoryShow[] {
  return (history ?? [])
    .map((show) => ({ ...show, themes: show.themes.filter((theme) => theme.match === "same") }))
    .filter((show) => show.themes.length);
}
