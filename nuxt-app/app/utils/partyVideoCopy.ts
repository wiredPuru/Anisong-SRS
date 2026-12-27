/** Closer than this reads as the same spot; the display only reports about once a second. */
const SAME_SPOT_SECONDS = 1;

/** Seconds as m:ss, or dashes while unknown. */
export function clockLabel(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "--:--";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** Where a jump lands, kept inside the video. */
export function jumpTarget(from: number, seconds: number, duration: number | null): number {
  return Math.min(Math.max(0, from + seconds), duration ?? Infinity);
}

/** How far the host's copy is from the display, in words. */
export function gapLabel(copyTime: number, displayTime: number | null): string {
  if (displayTime === null) return "The display hasn't reported yet";
  const gap = copyTime - displayTime;
  if (Math.abs(gap) < SAME_SPOT_SECONDS) return "Same spot as the display";
  return `${clockLabel(Math.abs(gap))} ${gap > 0 ? "ahead of" : "behind"} the display`;
}
