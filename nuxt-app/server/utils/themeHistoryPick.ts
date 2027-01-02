import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, card, song } from "../db/schema.ts";
import { type CardWithDetails, getCardsByIds } from "./cards.ts";
import { allowsBothSites, preferredProvider } from "./clipSource.ts";
import { getClipSource, getDefaultDownloadFolder, getPlaybackMode } from "./mediaLibrary.ts";
import { assertOnline } from "./networkMode.ts";
import { fromAnimeThemes, fromAnisongDb, type HistorySong, libraryCard } from "./partyHistoryAdd.ts";
import { type HistoryPick, matchHistoryPick, type PartyHistoryShow, type PartyHistoryTheme } from "./partyThemeHistory.ts";
import { titleKey } from "./textMatch.ts";

/** "saved" has a downloaded clip, "linked" is a card that still streams; null is not in the library. */
export type ThemeLibraryState = "saved" | "linked" | null;
export type LibraryHistoryShow = Omit<PartyHistoryShow, "themes"> & { themes: (PartyHistoryTheme & { library: ThemeLibraryState })[] };

export function markLibrary(shows: readonly PartyHistoryShow[]): LibraryHistoryShow[] {
  const ids = shows.flatMap((show) => show.aniListId ?? []);
  const rows = db
    .select({ aniListId: anime.aniListId, slot: song.themeSlot, title: song.title, native: song.titleNative, video: card.localVideoPath, audio: card.localAudioPath })
    .from(card)
    .innerJoin(song, eq(song.id, card.songId))
    .innerJoin(anime, eq(anime.id, song.animeId))
    .where(inArray(anime.aniListId, ids))
    .all();
  return shows.map((show) => {
    const own = rows.filter((row) => row.aniListId === show.aniListId);
    return {
      ...show,
      themes: show.themes.map((theme) => {
        const found = matchHistoryPick(own, { ...theme, exactSlot: theme.slotMatters }, (row) => ({ slot: row.slot, titles: [row.title, row.native] }));
        return { ...theme, library: !found ? null : found.video || found.audio ? "saved" : "linked" };
      }),
    };
  });
}

/** A song that is not in the library, in the shape /api/lookup/song-import takes. */
export interface ThemeCatalogSong {
  resultKey: string;
  animethemesThemeId: null;
  themeSlot: string;
  songTitle: string;
  songTitleNative: null;
  artistName: string;
  animeAniListId: number;
  animeAnimethemesId: null;
  animeTitleRomaji: string;
  videoUrl: string | null;
  audioUrl: string | null;
  clipBlocked: false;
}

interface ThemeSongSettings {
  audioOnly: boolean;
  clipSource: ReturnType<typeof getClipSource>;
  hasDownloadFolder: boolean;
}

export type ThemeSong = { settings: ThemeSongSettings } & (
  | { card: CardWithDetails }
  /** slotTakenBy is a different song the library already keeps in this slot, which adding this one would replace. */
  | { song: ThemeCatalogSong; slotTakenBy: string | null }
);

/** A different song with a card in this show's slot, by title. */
export function slotTakenBy(pick: Pick<HistoryPick, "aniListId" | "slot" | "song">): string | null {
  const taken = db
    .select({ title: song.title })
    .from(card)
    .innerJoin(song, eq(song.id, card.songId))
    .innerJoin(anime, eq(anime.id, song.animeId))
    .where(and(eq(anime.aniListId, pick.aniListId), eq(song.themeSlot, pick.slot)))
    .get();
  return taken && titleKey(taken.title) !== titleKey(pick.song) ? taken.title : null;
}

async function firstClip(pick: HistoryPick, sites: ((pick: HistoryPick) => Promise<HistorySong | null>)[]) {
  let unanswered = false;
  for (const site of sites) {
    // One site being down should not stop the other from answering.
    const found = await site(pick).catch(() => {
      unanswered = true;
      return null;
    });
    if (found && "catalog" in found) return { catalog: found.catalog };
  }
  return { unanswered };
}

/** What a row of the openings and endings plays: the library's own card, else a clip from the sites the Clip source setting allows. */
export async function findThemeSong(pick: HistoryPick): Promise<ThemeSong | { problem: string }> {
  const clipSource = getClipSource();
  const settings = { clipSource, audioOnly: getPlaybackMode() === "audioOnly", hasDownloadFolder: getDefaultDownloadFolder() !== null };
  const cardId = libraryCard(pick);
  const own = cardId === null ? undefined : getCardsByIds([cardId])[0];
  if (own) return { settings, card: own };

  assertOnline();
  const sites = preferredProvider(clipSource) === "animethemes" ? [fromAnimeThemes, fromAnisongDb] : [fromAnisongDb, fromAnimeThemes];
  const result = await firstClip(pick, allowsBothSites(clipSource) ? sites : sites.slice(0, 1));
  if (!result.catalog) {
    if (result.unanswered) return { problem: "A site didn't answer, so no clip was found. Try again in a moment." };
    return { problem: allowsBothSites(clipSource) ? "No clip was found for this song." : "No clip was found for this song on the site your Clip source setting uses." };
  }
  const { catalog } = result;
  return {
    settings,
    slotTakenBy: slotTakenBy(pick),
    song: {
      resultKey: `theme:${pick.aniListId}:${pick.slot}:${pick.song}`,
      animethemesThemeId: null,
      themeSlot: pick.slot,
      songTitle: catalog.songTitle,
      songTitleNative: null,
      artistName: catalog.artistName,
      animeAniListId: pick.aniListId,
      animeAnimethemesId: null,
      animeTitleRomaji: catalog.animeRomaji,
      videoUrl: catalog.videoUrl,
      audioUrl: catalog.audioUrl,
      clipBlocked: false,
    },
  };
}

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "" && value.length <= 300;

export function parseThemePick(body: unknown): HistoryPick | { error: string } {
  const { aniListId, slot, song: title, exactSlot = false } = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (!Number.isSafeInteger(aniListId) || (aniListId as number) < 1 || !isText(slot) || !isText(title) || typeof exactSlot !== "boolean") {
    return { error: "aniListId, slot and song are required" };
  }
  return { aniListId: aniListId as number, slot, song: title, version: null, exactSlot };
}
