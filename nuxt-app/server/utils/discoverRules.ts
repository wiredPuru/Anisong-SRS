import { ENDLESS_TIERS, parseDifficulties, type DifficultyWeights, type EndlessTier } from "./difficultyMix.ts";
import { artistKey } from "./endlessSpacing.ts";
import { titleKey } from "./songPopularity.ts";

/** An online song Discover plays: Listen's own catalog song, with what spacing needs. */
export interface DiscoverSong {
  resultKey: string;
  animethemesThemeId: number | null;
  themeSlot: string;
  songTitle: string | null;
  songTitleNative: string | null;
  artistName: string | null;
  animeAniListId: number;
  animeAnimethemesId: number | null;
  animeTitleRomaji: string;
  videoUrl: string | null;
  audioUrl: string | null;
  clipBlocked: boolean;
  annSongId: number;
  /** The difficulty it was picked for; null for Random. */
  tier: EndlessTier | null;
}

/** Songs played before one may come back, and how few when nothing else is left. */
export const SONG_WAIT = 500;
export const SHORT_SONG_WAIT = 50;
const MAX_UPCOMING = 20;
const MAX_TEXT = 1000;

const isId = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;
const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "" && value.length <= MAX_TEXT;
const textOrNull = (value: unknown): string | null => (isText(value) ? value : null);

export function parseDiscoverSong(value: unknown): DiscoverSong | null {
  if (typeof value !== "object" || value === null) return null;
  const song = value as Record<string, unknown>;
  if (!isId(song.annSongId) || !isId(song.animeAniListId) || !isText(song.themeSlot) || !isText(song.animeTitleRomaji)) return null;
  const videoUrl = textOrNull(song.videoUrl);
  const audioUrl = textOrNull(song.audioUrl);
  if (!videoUrl && !audioUrl) return null;
  return {
    resultKey: `adb:${song.annSongId}`,
    animethemesThemeId: isId(song.animethemesThemeId) ? song.animethemesThemeId : null,
    themeSlot: song.themeSlot,
    songTitle: textOrNull(song.songTitle),
    songTitleNative: textOrNull(song.songTitleNative),
    artistName: textOrNull(song.artistName),
    animeAniListId: song.animeAniListId,
    animeAnimethemesId: isId(song.animeAnimethemesId) ? song.animeAnimethemesId : null,
    animeTitleRomaji: song.animeTitleRomaji,
    videoUrl,
    audioUrl,
    clipBlocked: song.clipBlocked === true,
    annSongId: song.annSongId,
    tier: ENDLESS_TIERS.find((tier) => tier === song.tier) ?? null,
  };
}

export interface DiscoverRequest {
  difficulties: DifficultyWeights | null;
  /** Songs already waiting to play, in order. */
  upcoming: DiscoverSong[];
}

export function parseDiscoverRequest(body: unknown): DiscoverRequest | { error: string } {
  if (typeof body !== "object" || body === null) return { error: "Invalid Discover request" };
  const { difficulties: given, upcoming = [] } = body as Record<string, unknown>;
  const parsed = parseDifficulties(given, true);
  if ("error" in parsed) return parsed;
  if (!Array.isArray(upcoming) || upcoming.length > MAX_UPCOMING) return { error: `upcoming must be a list of at most ${MAX_UPCOMING} songs` };
  const songs = upcoming.map(parseDiscoverSong);
  if (songs.includes(null)) return { error: "upcoming holds an invalid song" };
  return { difficulties: parsed.difficulties, upcoming: songs as DiscoverSong[] };
}

export interface OwnedSong {
  aniListId: number;
  title: string;
  titleNative: string | null;
  artistName: string;
  themeSlot: string;
}

/**
 * Tells whether an online song already has a card. By show and title, since
 * AnisongDB and AnimeThemes number openings differently; only an insert's slot
 * names one exact song. The same title by the same artist is the same song in
 * any show, such as an old opening used again in a later season.
 */
export function ownedSongs(rows: readonly OwnedSong[]): (song: { annSongId: number; aniListId: number; songTitle: string | null; artistName: string | null }) => boolean {
  const byArtist = (title: string, artist: string | null) => {
    const key = artist && artistKey(artist) ? titleKey(artist) : "";
    return key ? `${key}/${title}` : null;
  };
  const titles = new Set<string>();
  const recordings = new Set<string>();
  const inserts = new Set<string>();
  for (const row of rows) {
    for (const title of [row.title, row.titleNative]) {
      const key = title ? titleKey(title) : "";
      if (!key) continue;
      titles.add(`${row.aniListId}:${key}`);
      const recording = byArtist(key, row.artistName);
      if (recording) recordings.add(recording);
    }
    if (row.themeSlot.startsWith("IN-")) inserts.add(row.themeSlot);
  }
  return ({ annSongId, aniListId, songTitle, artistName }) => {
    if (inserts.has(`IN-${annSongId}`)) return true;
    const key = songTitle ? titleKey(songTitle) : "";
    if (!key) return false;
    const recording = byArtist(key, artistName);
    return titles.has(`${aniListId}:${key}`) || (recording !== null && recordings.has(recording));
  };
}

/** Tells whether an online song was marked Not interested, in this show or another. */
export function dismissedSongs(dismissed: readonly DiscoverSong[]): ReturnType<typeof ownedSongs> {
  const ids = new Set(dismissed.map((song) => song.annSongId));
  const isSame = ownedSongs(dismissed.map((song) => ({
    aniListId: song.animeAniListId,
    title: song.songTitle ?? "",
    titleNative: song.songTitleNative,
    artistName: song.artistName ?? "",
    themeSlot: song.themeSlot,
  })));
  return (song) => ids.has(song.annSongId) || isSame(song);
}
