import type { PartySongCensor } from "~/composables/usePartyHost";

export type QueueCensorKey = PartySongCensor["status"] | "none";

/** What a queue row's Titles badge shows for a song's title card scan. */
export function queueCensorStatus({ censor }: { censor: PartySongCensor | null }): { key: QueueCensorKey; mark: string; label: string } {
  if (!censor) return { key: "none", mark: "○", label: "Not scanned for title cards yet" };
  const count = censor.boxes.length;
  const kept = count ? ". The last scan's blur stays on" : "";
  const when = censor.scannedAt === null ? "" : ` (scanned ${scanDateLabel(censor.scannedAt)})`;
  switch (censor.status) {
    case "queued":
      return { key: "queued", mark: "…", label: "Waiting to be scanned for title cards" };
    case "scanning":
      return { key: "scanning", mark: "⏳", label: "Claude is scanning for title cards" };
    case "failed":
      return { key: "failed", mark: "⚠", label: `Scan failed: ${censor.error ?? "unknown error"}${kept}` };
    default:
      return { key: "ready", mark: "✓", label: `${count ? `Ready: ${count} blur${count === 1 ? "" : "s"}` : "Ready: nothing to blur"}${when}` };
  }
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
