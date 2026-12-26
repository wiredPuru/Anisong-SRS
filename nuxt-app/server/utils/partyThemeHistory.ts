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
}

export interface PartyHistoryShow {
  title: string;
  year: number | null;
  /** The show the current song is from, as opposed to another season or film. */
  current: boolean;
  themes: PartyHistoryTheme[];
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
      const themes = show.themes
        .map((theme): PartyHistoryTheme => ({
          slot: theme.slot,
          song: theme.titles[0] ?? "",
          artist: theme.artist,
          versions: theme.versions,
          match: key !== null && theme.titles.some((title) => titleKey(title) === key) ? "same" : null,
        }))
        .sort((a, b) => slotKind(a.slot) - slotKind(b.slot) || slotNumber(a.slot) - slotNumber(b.slot));
      if (current) markPlaying(themes, song);
      return { title: show.title, year: show.year, current, themes };
    })
    .filter((show) => show.themes.length || show.current);

  if (!history.some((show) => show.current)) {
    history.push({ title: song.animeTitle, year: null, current: true, themes: [playingEntry(song)] });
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
});

function markPlaying(themes: PartyHistoryTheme[], song: CurrentSong): void {
  const same = themes.filter((theme) => theme.match === "same");
  const playing = same.find((theme) => theme.slot === song.themeSlot) ?? (same.length === 1 ? same[0] : undefined);
  if (playing) playing.match = "playing";
  // Nothing by that title: the provider spells it differently, or lacks it.
  else if (!same.length) themes.unshift(playingEntry(song));
}

/** Only where the song was used besides the entry playing, for the display's reveal card. */
export function otherUses(history: readonly PartyHistoryShow[] | null): PartyHistoryShow[] {
  return (history ?? [])
    .map((show) => ({ ...show, themes: show.themes.filter((theme) => theme.match === "same") }))
    .filter((show) => show.themes.length);
}
