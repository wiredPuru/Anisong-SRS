// Turns an analyser's spectrum into bar heights that move with the song.

const LOW_HZ = 40;
const HIGH_HZ = 12_000;
/** The least spread, out of 1, a band is stretched over, so near-silence stays still. */
const MIN_SPREAD = 0.12;
const SILENCE = 0.02;

/** The analyser bins each bar covers, spaced evenly by pitch: [start, end) pairs. */
export function barBins(bars: number, binCount: number, sampleRate: number): [number, number][] {
  const hzPerBin = sampleRate / 2 / binCount;
  const top = Math.min(HIGH_HZ, sampleRate / 2);
  const edge = (i: number) => LOW_HZ * (top / LOW_HZ) ** (i / bars);
  return Array.from({ length: bars }, (_, i): [number, number] => {
    const start = Math.min(binCount - 1, Math.floor(edge(i) / hzPerBin));
    return [start, Math.min(binCount, Math.max(start + 1, Math.ceil(edge(i + 1) / hzPerBin)))];
  });
}

/**
 * Follows each band's own recent quietest and loudest levels and shows where it
 * sits between them. Modern songs keep every band near full volume, so raw
 * levels would barely move; this makes drums and vocals visible at any volume.
 */
export function createBarFollower(bars: number) {
  const low = new Array<number>(bars).fill(1);
  const high = new Array<number>(bars).fill(0);
  const heights = new Array<number>(bars).fill(0);

  return function follow(spectrum: Uint8Array, bins: readonly (readonly [number, number])[], dtSeconds: number): number[] {
    const drift = 1 - Math.exp(-dtSeconds / 2.5);
    const fall = 1 - Math.exp(-dtSeconds / 0.12);
    for (let i = 0; i < bars; i++) {
      const [start, end] = bins[i]!;
      let peak = 0;
      for (let bin = start; bin < end; bin++) peak = Math.max(peak, spectrum[bin] ?? 0);
      const level = peak / 255;
      low[i] = level < low[i]! ? level : low[i]! + (level - low[i]!) * drift;
      high[i] = level > high[i]! ? level : high[i]! + (level - high[i]!) * drift;
      const spread = Math.max(MIN_SPREAD, high[i]! - low[i]!);
      const target = level < SILENCE ? 0 : Math.min(1, 0.25 * level + 0.75 * ((level - low[i]!) / spread));
      // Jump up on a beat, ease back down after it.
      heights[i] = target > heights[i]! ? target : heights[i]! + (target - heights[i]!) * fall;
    }
    return heights;
  };
}
