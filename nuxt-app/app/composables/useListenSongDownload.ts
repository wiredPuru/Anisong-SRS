import { reactive, type Ref } from "vue";
import type { CardWithDetails } from "./useStudySession";
import { extractErrorMessage } from "./useApiError";
import { useCardDownloads } from "./useCardDownloads";
import type { ClipSource } from "../utils/clipSource";
import { libraryListenTrack, listenDownloadState, type ListenCatalogSong, type ListenTrack } from "../utils/listenRequests";

interface SongImport {
  songId: number;
  videoUrl: string | null;
  audioUrl: string | null;
  existingCard: CardWithDetails | null;
  noAnimethemesMatch: boolean;
}

// Where a catalog song becomes a library card: only on an explicit Add or
// Download click. Play now and Play next never create one (feature 122).
// `keepExisting` refuses a song whose slot a different library song holds.
export async function addCatalogSong(song: ListenCatalogSong, keepExisting = false): Promise<CardWithDetails> {
  const imported = await $fetch<SongImport>("/api/lookup/song-import", { method: "POST", body: keepExisting ? { ...song, keepExisting } : song });
  if (imported.noAnimethemesMatch) {
    const statusMessage = "Not on AnimeThemes.moe, so Themes only mode won't add it.";
    throw Object.assign(new Error(statusMessage), { data: { statusMessage } });
  }
  if (imported.existingCard) return imported.existingCard;
  const created = await $fetch<{ card: CardWithDetails }>("/api/cards", {
    method: "POST",
    body: {
      songId: imported.songId,
      animethemesVideoUrl: imported.videoUrl ?? undefined,
      animethemesAudioUrl: imported.audioUrl ?? undefined,
    },
  });
  return created.card;
}

export function useListenSongDownload(audioOnly: Ref<boolean>, clipSource: Ref<ClipSource>) {
  const { downloading, downloadProgress, downloadError, downloadKey, downloadMedia } = useCardDownloads();
  const preparing = reactive<Record<string, boolean>>({});

  const state = (track: ListenTrack) => listenDownloadState(track, audioOnly.value, clipSource.value);
  const progressKey = (track: ListenTrack) => {
    const plan = state(track);
    return plan && plan !== "downloaded" ? downloadKey(track.key, plan.kind) : null;
  };
  const busy = (track: ListenTrack) => Boolean(preparing[track.key] || Object.keys(downloading)
    .some((key) => key.startsWith(`${track.key}:`) && downloading[key]));

  // Resolves to the card to show in place of the row, or null when nothing
  // changed (the error is left in `downloadError` under the track's key).
  async function download(track: ListenTrack): Promise<CardWithDetails | null> {
    if (busy(track)) return null;
    downloadError[track.key] = null;
    let card: CardWithDetails;
    if (track.kind === "library") {
      card = track.card;
    } else {
      preparing[track.key] = true;
      try {
        card = await addCatalogSong(track.song);
      } catch (error) {
        downloadError[track.key] = extractErrorMessage(error, "Couldn't add the song to your library.");
        return null;
      } finally {
        preparing[track.key] = false;
      }
    }
    const plan = state(libraryListenTrack(card));
    if (plan === "downloaded") return card;
    if (!plan) {
      downloadError[track.key] = "No clip your Clip source setting allows to download.";
      return track.kind === "catalog" ? card : null;
    }
    const updated = await downloadMedia<CardWithDetails>(track.key, card.id, plan.kind);
    return updated ?? (track.kind === "catalog" ? card : null);
  }

  return { state, progressKey, busy, preparing, downloadProgress, downloadError, download };
}
