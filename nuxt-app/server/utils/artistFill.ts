import type { AnisongTheme } from "../lib/anisongdb.ts";
import { titleKey } from "./textMatch.ts";
import { isInsertSlot } from "./themeSlot.ts";

/** What an import stores when no provider named an artist. */
export const UNKNOWN_ARTIST = "Unknown Artist";

export interface ArtistFillSong {
  animeTitle: string;
  songTitle: string;
  themeSlot: string;
}

/** "anisongdb" is an exact title match, "list" Claude's match in that same list, "memory" Claude's own knowledge. */
export interface ArtistFind {
  artist: string;
  from: "anisongdb" | "list" | "memory";
}

type ListedTheme = Pick<AnisongTheme, "themeSlot" | "songTitle" | "artistName">;

/** The artist the database gives this exact title, unless two artists share it and the slot cannot tell them apart. */
export function artistFromThemes(song: ArtistFillSong, themes: readonly ListedTheme[]): string | null {
  const key = titleKey(song.songTitle);
  if (!key) return null;
  const insert = isInsertSlot(song.themeSlot);
  const matches = themes.filter((theme) => theme.artistName && titleKey(theme.artistName) !== titleKey(UNKNOWN_ARTIST) && isInsertSlot(theme.themeSlot) === insert && titleKey(theme.songTitle) === key);
  const artists = (list: readonly ListedTheme[]) => [...new Set(list.map((theme) => theme.artistName!))];
  const all = artists(matches);
  if (all.length === 1) return all[0]!;
  const sameSlot = artists(matches.filter((theme) => theme.themeSlot === song.themeSlot));
  return sameSlot.length === 1 ? sameSlot[0]! : null;
}

/** The songs an exact title match names, each looked for only in its own show's list. */
export function matchArtists<T extends Omit<ArtistFillSong, "animeTitle"> & { aniListId: number }>(songs: readonly T[], themesByShow: ReadonlyMap<number, readonly ListedTheme[]>): { song: T; artist: string }[] {
  return songs.flatMap((song) => {
    const artist = artistFromThemes({ ...song, animeTitle: "" }, themesByShow.get(song.aniListId) ?? []);
    return artist ? [{ song, artist }] : [];
  });
}

const slotLabel = (slot: string) => (isInsertSlot(slot) ? "Insert song" : slot);

export function artistPrompt(song: ArtistFillSong, themes: readonly ListedTheme[]): string {
  const list = themes.filter((theme) => theme.songTitle && theme.artistName).map((theme) => `- ${slotLabel(theme.themeSlot)} | ${theme.songTitle} | ${theme.artistName}`);
  return `Who performs this anime song?
Anime: ${song.animeTitle}
Theme: ${slotLabel(song.themeSlot)}
Song: ${song.songTitle}

A database lists these songs for the anime, as number | song | artist. Its numbering and romanization can differ from the ones above:
${list.join("\n") || "- none"}

If one of them is the same song, copy its artist exactly and use "list". A cover, remix, instrumental or other version by someone else is not the same song. If none is, answer from your own knowledge only when you are certain, with the performer and not the composer, and use "memory". Otherwise use null.
Answer with JSON only: {"artist": string or null, "from": "list" or "memory"}`;
}

const NAME_MAX = 200;

/** Claude's answer, or null when it did not know. "unreadable" is a reply with no answer in it. */
export function parseArtistReply(text: string, themes: readonly ListedTheme[]): ArtistFind | null | "unreadable" {
  // It sometimes follows a first answer with a corrected one, so the last readable one counts.
  for (const [json] of [...text.matchAll(/\{[^{}]*\}/g)].reverse()) {
    let raw: { artist?: unknown };
    try {
      raw = JSON.parse(json) as { artist?: unknown };
    } catch {
      continue;
    }
    if (raw.artist === null) return null;
    if (typeof raw.artist !== "string") continue;
    const artist = raw.artist.trim();
    if (!artist || artist.length > NAME_MAX || titleKey(artist) === titleKey(UNKNOWN_ARTIST)) return null;
    // Checked here rather than believed, so the host is told truthfully where a name came from.
    return { artist, from: themes.some((theme) => theme.artistName === artist) ? "list" : "memory" };
  }
  return "unreadable";
}
