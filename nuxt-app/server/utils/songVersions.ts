import { themeSlotType } from "./themeSlot.ts";

export interface SongChoice {
  /** One card per song: the same title again in this show is left out. */
  skipRepeats: boolean;
  /** "TV ver.", "remix" and the like are left out when the show has another take of the song. */
  skipVersions: boolean;
}

interface PickableTheme {
  songId: number;
  themeSlot: string;
  songTitle: string;
}

const VERSION_WORD = /(?:^| )(?:ver|vers|version|mix|remix|arrange|arranged|arrangement|edit|size|acoustic|instrumental|inst|karaoke|cover)(?: |$)/;
const DECORATIONS = [/\([^()]*\)/g, /\[[^[\]]*\]/g, /~[^~]*~/g, /(?<=^|\s)-(?=\S).+?-(?=\s|$)/g];

/** Words only, so "Cagayake! Girls" and "cagayake girls" are the same title. */
function words(title: string): string {
  return title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function withoutVersion(title: string): string {
  const plain = title.normalize("NFKC").replaceAll("\u301c", "~");
  return DECORATIONS.reduce((text, pattern) => text.replace(pattern, (part) => (VERSION_WORD.test(words(part)) ? " " : part)), plain);
}

interface SongName {
  full: string;
  /** The song without its version: equal to `full` when the title names none. */
  song: string;
}

/**
 * "Song ~TV ver.~" is a version whatever else the show has. "Song Winter ver."
 * does not say where the title ends, so it only counts when "Song" is there too.
 */
function nameSongs(titles: string[]): SongName[] {
  const names = titles.map((title) => {
    const full = words(title) || title;
    return { full, song: words(withoutVersion(title)) || full };
  });
  const songs = [...new Set(names.map((name) => name.song))].sort((a, b) => b.length - a.length);
  return names.map((name) => {
    if (name.song !== name.full) return name;
    const plain = songs.find((song) => name.full.startsWith(`${song} `) && VERSION_WORD.test(name.full.slice(song.length)));
    return { full: name.full, song: plain ?? name.full };
  });
}

const SLOT_ORDER = ["OP", "ED", "IN"];

function slotRank(slot: string): number[] {
  const type = themeSlotType(slot);
  return [type ? SLOT_ORDER.indexOf(type) : SLOT_ORDER.length, Number(slot.match(/\d+/)?.[0] ?? 0)];
}

/**
 * Leaves out the songs of one show that would only repeat another. Of the same
 * song, one that can be played is kept first, then an opening or ending over an
 * insert, one already in the library, the normal version, and the earliest slot.
 */
export function pickSongs<T extends PickableTheme>(themes: T[], choice: SongChoice, state: { inLibrary: (theme: T) => boolean; playable: (theme: T) => boolean }): T[] {
  if (!choice.skipRepeats && !choice.skipVersions) return themes;
  const names = nameSongs(themes.map((theme) => theme.songTitle));
  const entries = themes.map((theme, index) => {
    const { full, song } = names[index]!;
    const [type, number] = slotRank(theme.themeSlot);
    const isVersion = song !== full;
    const rank = [Number(!state.playable(theme)), Number(type! >= SLOT_ORDER.indexOf("IN")), Number(!state.inLibrary(theme)), Number(choice.skipVersions && isVersion), type!, number!, index];
    return { theme, full, song, isVersion, rank };
  });
  const firstOf = (key: "full" | "song") => {
    const first = new Map<string, (typeof entries)[number]>();
    for (const entry of entries) {
      const held = first.get(entry[key]);
      if (!held || compareRanks(entry.rank, held.rank) < 0) first.set(entry[key], entry);
    }
    return first;
  };
  const bySong = firstOf("song");
  const repeatKey = choice.skipVersions ? "song" : "full";
  const byTitle = firstOf(repeatKey);
  return entries
    .filter((entry) => !choice.skipVersions || !entry.isVersion || bySong.get(entry.song) === entry)
    .filter((entry) => !choice.skipRepeats || byTitle.get(entry[repeatKey]) === entry)
    .map((entry) => entry.theme);
}

function compareRanks(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
}
