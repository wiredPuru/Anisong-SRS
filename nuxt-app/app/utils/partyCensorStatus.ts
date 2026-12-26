import type { PartyCensorBox, PartySongCensor } from "~/composables/usePartyHost";

export type QueueCensorKey = PartySongCensor["status"] | "none";

/** What a queue row's Titles badge shows for a song's title card scan. */
export function queueCensorStatus({ censor }: { censor: PartySongCensor | null }): { key: QueueCensorKey; mark: string; label: string } {
  if (!censor) return { key: "none", mark: "○", label: "Not scanned for title cards yet" };
  const count = censor.boxes.length;
  switch (censor.status) {
    case "queued":
      return { key: "queued", mark: "…", label: "Waiting to be scanned for title cards" };
    case "scanning":
      return { key: "scanning", mark: "⏳", label: "Claude is scanning for title cards" };
    case "failed":
      return { key: "failed", mark: "⚠", label: `Scan failed: ${censor.error ?? "unknown error"}` };
    default:
      return { key: "ready", mark: "✓", label: count ? `Ready: ${count} area${count === 1 ? "" : "s"} blurred` : "Ready: nothing to blur" };
  }
}

export const CENSOR_KIND_LABELS: Record<PartyCensorBox["kind"], string> = { anime: "Anime title", song: "Song name", artist: "Artist" };

/** The areas blurred at one moment of a clip. */
export function censorBoxesAt<T extends { start: number; end: number }>(boxes: readonly T[], seconds: number): T[] {
  return boxes.filter((box) => seconds >= box.start && seconds < box.end);
}

/** Full strength is an eighth of the picture's height, far past reading a full-screen logo. */
export const CENSOR_BLUR_PER_STEP = 0.125;

/** How few pixels an area is redrawn from: each covers the blur strength's share of the picture's height. */
export function censorAreaCells(box: { w: number; h: number }, aspect: number, blur: number): { cols: number; rows: number } {
  const cell = Math.max(1, blur * CENSOR_BLUR_PER_STEP) / 100;
  return { cols: Math.max(1, Math.round((box.w * aspect) / cell)), rows: Math.max(1, Math.round(box.h / cell)) };
}

/** Clip seconds as "0:05.5". */
export function clipTimeLabel(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round((seconds - minutes * 60) * 10) / 10;
  return `${minutes}:${rest < 10 ? "0" : ""}${rest}`;
}

/** "12.3k" style token counts. */
export function tokenLabel(count: number): string {
  return count < 1000 ? String(count) : `${(count / 1000).toFixed(1)}k`;
}
