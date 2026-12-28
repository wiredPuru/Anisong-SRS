/** The stretch of a clip that plays, in its own seconds. */
export interface PartySongPart {
  start: number;
  end: number;
}

/** A part of this length somewhere in the song, picked by `fraction` (0 to 1); null when the song is no longer than that. */
export function songPart(duration: number, seconds: number | null, fraction: number): PartySongPart | null {
  if (seconds === null || !Number.isFinite(duration) || duration <= seconds) return null;
  const start = Math.min(Math.max(fraction, 0), 1) * (duration - seconds);
  return { start, end: start + seconds };
}

/** False once the host jumps outside the part, which means they want the rest of the song. */
export function insidePart(part: PartySongPart, seconds: number): boolean {
  return seconds >= part.start && seconds < part.end;
}

/** How much of the song, or of its part, has played: 0 to 1, or null until the clip's length is known. */
export function playedFraction(seconds: number, duration: number, part: PartySongPart | null): number | null {
  const start = part?.start ?? 0;
  const length = (part?.end ?? duration) - start;
  if (!Number.isFinite(length) || length <= 0) return null;
  return Math.min(1, Math.max(0, (seconds - start) / length));
}

/** Whole seconds typed by the host, kept in range; null when it is not a number. */
export function parsePartSeconds(text: string, range: { min: number; max: number }): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  return Math.min(range.max, Math.max(range.min, Number(text)));
}
