import { isRemoteUrlAllowed, type ClipSource } from "./clipSource";
import type { ListenMediaCard } from "./listenRequests";

export interface PreviewSource {
  kind: "video" | "audio";
  url: string;
}

type Clips = Pick<ListenMediaCard, "localVideoPath" | "localAudioPath" | "animethemesVideoUrl" | "animethemesAudioUrl">;

/** What to play for a preview, best first; the next one is tried when one fails. */
export function previewSources(clips: Clips, audioOnly: boolean, clipSource: ClipSource): PreviewSource[] {
  const of = (kind: PreviewSource["kind"], path: string | null, remote: string | null): PreviewSource[] => [
    ...(path ? [{ kind, url: `/api/media?path=${encodeURIComponent(path)}` }] : []),
    ...(remote && isRemoteUrlAllowed(remote, clipSource) ? [{ kind, url: `/api/media/stream?url=${encodeURIComponent(remote)}` }] : []),
  ];
  return [
    ...(audioOnly ? [] : of("video", clips.localVideoPath, clips.animethemesVideoUrl)),
    ...of("audio", clips.localAudioPath, clips.animethemesAudioUrl),
  ];
}
