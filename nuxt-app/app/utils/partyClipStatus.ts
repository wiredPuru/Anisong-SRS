import type { PartyClipStatus, PartySeriesStatus } from "~/composables/usePartyHost";

export type QueueClipStatusKey = PartyClipStatus | "waiting" | "partial";

const STATUS: Record<QueueClipStatusKey, { mark: string; label: string }> = {
  ready: { mark: "✓", label: "Downloaded and ready to play" },
  fetching: { mark: "⏳", label: "Downloading this song" },
  failed: { mark: "⚠", label: "This song failed to load" },
  noSource: { mark: "⚠", label: "No other source found for this song" },
  partial: { mark: "◐", label: "Ready to play, but its list of openings and endings could not be fully loaded" },
  waiting: { mark: "○", label: "Not downloaded yet; it downloads when it is a few songs away" },
};

/**
 * The icon a host queue row shows. A song the server has not looked at yet is
 * ready when it is a library file, else still waiting to download. The tick
 * also waits for the show's openings and endings, so the host has them to judge by.
 */
export function queueClipStatus(item: { status: PartyClipStatus | null; origin: "local" | "stream"; history: PartySeriesStatus | null }): { key: QueueClipStatusKey; mark: string; label: string } {
  const key: QueueClipStatusKey = item.status ?? (item.origin === "local" ? "ready" : "waiting");
  if (key === "ready" && item.history !== "ready") {
    if (item.history === "partial") return { key: "partial", ...STATUS.partial };
    if (item.history === "loading") return { key: "fetching", mark: STATUS.fetching.mark, label: "Loading this show's openings and endings" };
    return { key: "waiting", mark: STATUS.waiting.mark, label: "The song is downloaded; its openings and endings load when it is a few songs away" };
  }
  const label = key === "ready" && item.origin === "local" ? "Downloaded to your library" : STATUS[key].label;
  return { key, mark: STATUS[key].mark, label };
}

/** What went wrong with a song's clip, in words, or null when nothing did. */
export function clipProblem({ status }: { status: PartyClipStatus | null }): string | null {
  if (status === "failed") return "This song failed to load.";
  if (status === "noSource") return "The other source doesn't have this song.";
  return null;
}
