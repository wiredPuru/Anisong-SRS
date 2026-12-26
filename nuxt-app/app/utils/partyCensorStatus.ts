import type { PartyCensorBox, PartySongCensor } from "~/composables/usePartyHost";

export type QueueCensorKey = PartySongCensor["status"] | "none";

/** What a queue row's Titles badge shows for a song's title card scan. */
export function queueCensorStatus({ censor }: { censor: PartySongCensor | null }): { key: QueueCensorKey; mark: string; label: string } {
  if (!censor) return { key: "none", mark: "○", label: "Not scanned for title cards yet" };
  const count = censor.boxes.length;
  const kept = count ? ". The last scan's blur stays on" : "";
  const when = censor.scannedAt === null ? "" : ` (scanned ${scanDateLabel(censor.scannedAt)})`;
  switch (censor.status) {
    case "queued":
      return { key: "queued", mark: "…", label: censor.key ? "Waiting to be scanned for title cards" : "Will be scanned once its video has loaded" };
    case "scanning":
      return { key: "scanning", mark: "⏳", label: "Claude is scanning for title cards" };
    case "failed":
      return { key: "failed", mark: "⚠", label: `Scan failed: ${censor.error ?? "unknown error"}${kept}` };
    default:
      return { key: "ready", mark: "✓", label: `${count ? `Ready: ${count} blur${count === 1 ? "" : "s"}` : "Ready: nothing to blur"}${when}` };
  }
}

export const CENSOR_KIND_LABELS: Record<PartyCensorBox["kind"], string> = { anime: "Anime title", song: "Song name", artist: "Artist" };

export const isWholePicture = (box: { w: number; h: number }) => box.w >= 1 && box.h >= 1;

/** Full strength is an eighth of the picture's height. */
export const CENSOR_BLUR_PER_STEP = 0.125;

/**
 * How few pixels an area is redrawn from: each covers the blur strength's share
 * of the picture's height. A whole-picture blur hides a large or moving logo,
 * whose shape survives longer, so it gets twice the strength.
 */
export function censorAreaCells(box: { w: number; h: number }, aspect: number, blur: number): { cols: number; rows: number } {
  const cell = Math.max(1, blur * CENSOR_BLUR_PER_STEP * (isWholePicture(box) ? 2 : 1)) / 100;
  return { cols: Math.max(1, Math.round((box.w * aspect) / cell)), rows: Math.max(1, Math.round(box.h / cell)) };
}

/** When a saved scan was made: "today", or a date such as "Dec 25, 2026". */
export function scanDateLabel(scannedAt: number, now = new Date()): string {
  const date = new Date(scannedAt);
  return date.toDateString() === now.toDateString() ? "today" : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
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
