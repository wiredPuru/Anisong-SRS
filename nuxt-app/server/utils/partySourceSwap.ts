import { fetchAnimeFromAniList } from "../lib/anilist.ts";
import { fetchAnimeThemesByAniListId } from "../lib/animethemes.ts";
import { fetchThemesByMalId } from "../lib/anisongdb.ts";
import { clipProvider, type PartyClip, type PartyClipProvider } from "./partyGame.ts";
import { titleKey } from "./textMatch.ts";

interface ThemeClips {
  songTitle: string | null;
  videoUrl: string | null;
  audioUrl: string | null;
}

/**
 * The other provider's clip for a song, matched on its title only: the two
 * providers number OP/ED slots differently (feature 60a), so a slot match could
 * play a different song. Keeps the current kind when it can.
 */
export function matchAlternateClip(themes: ThemeClips[], songTitle: string, preferKind: PartyClip["kind"], audioOnly: boolean): PartyClip | null {
  const key = titleKey(songTitle);
  if (!key) return null;
  const video = (theme: ThemeClips) => (!audioOnly && theme.videoUrl ? theme.videoUrl : null);
  for (const theme of themes) {
    if (titleKey(theme.songTitle) !== key) continue;
    const videoUrl = video(theme);
    if (preferKind === "video" && videoUrl) return { kind: "video", source: { type: "remote", url: videoUrl } };
    if (theme.audioUrl) return { kind: "audio", source: { type: "remote", url: theme.audioUrl } };
    if (videoUrl) return { kind: "video", source: { type: "remote", url: videoUrl } };
  }
  return null;
}

type RemoteProvider = Exclude<PartyClipProvider, "local">;

/** Where to look instead, in order: the other provider, or either one for a local file. */
export function swapTargets(current: PartyClip): RemoteProvider[] {
  const provider = clipProvider(current);
  if (provider === "local") return ["animethemes", "anisongdb"];
  return [provider === "animethemes" ? "anisongdb" : "animethemes"];
}

interface SwapRequest {
  aniListId: number;
  songTitle: string;
  current: PartyClip;
  audioOnly: boolean;
}

/** Looks the song up elsewhere; null when nowhere has a matching clip. One provider being down does not stop the next. */
export async function findAlternateClip(options: SwapRequest): Promise<PartyClip | null> {
  for (const provider of swapTargets(options.current)) {
    const clip = await clipFrom(provider, options).catch(() => null);
    if (clip) return clip;
  }
  return null;
}

async function clipFrom(provider: RemoteProvider, options: SwapRequest): Promise<PartyClip | null> {
  const { aniListId, songTitle, current, audioOnly } = options;
  if (provider === "animethemes") {
    const result = await fetchAnimeThemesByAniListId(aniListId);
    return matchAlternateClip(result?.themes ?? [], songTitle, current.kind, audioOnly);
  }
  const anime = await fetchAnimeFromAniList(aniListId);
  if (!anime?.malId) return null;
  const themes = await fetchThemesByMalId(anime.malId, aniListId, { includeInserts: true });
  return matchAlternateClip(themes, songTitle, current.kind, audioOnly);
}
