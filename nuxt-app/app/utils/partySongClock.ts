/** Client copy of server/utils/partyClock.ts's PartyClock. */
export interface PartyClock {
  at: number;
  duration: number | null;
  playing: boolean;
}

/** Where the song is now, `sinceSeconds` after the clock arrived; null while its length is unknown. */
export function songProgress(clock: PartyClock | null, sinceSeconds: number): { fraction: number; left: number } | null {
  if (!clock?.duration || clock.duration <= 0) return null;
  const at = Math.min(clock.duration, clock.at + (clock.playing ? Math.max(0, sinceSeconds) : 0));
  return { fraction: at / clock.duration, left: Math.ceil(clock.duration - at) };
}
