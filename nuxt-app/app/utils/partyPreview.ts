import type { PartyPositionReport } from "~/composables/usePartyDisplay";
import type { PartyCensorBox } from "~/composables/usePartyHost";

/** Same as CENSOR_HOLD_SECONDS in server/utils/partyGame.ts: how long a blur outlasts its box. */
const CENSOR_HOLD_SECONDS = 1;
/** Closer than this to the display is close enough; every seek costs a stutter. */
const MAX_DRIFT_SECONDS = 0.4;

/** Where the display's clip is now, from its last report and how long ago that arrived. */
export function displayTimeNow(report: PartyPositionReport, msSinceReport: number): number {
  const time = report.currentTime + (report.playing ? Math.max(0, msSinceReport) / 1000 : 0);
  return report.duration === null ? time : Math.min(time, report.duration);
}

/** The time the host's copy should jump to, or null when it is already in step. */
export function previewSeek(previewTime: number, displayTime: number): number | null {
  return Math.abs(previewTime - displayTime) > MAX_DRIFT_SECONDS ? displayTime : null;
}

/** The blurs on the display at a moment of the clip. */
export function blursAt(boxes: readonly PartyCensorBox[], seconds: number): PartyCensorBox[] {
  return boxes.filter((box) => seconds >= box.start && seconds < box.end + CENSOR_HOLD_SECONDS);
}
