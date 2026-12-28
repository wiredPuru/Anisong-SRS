// Blur is in pixels on a 1080-line screen. In share-of-height terms the same
// setting hides as much on a 4K TV as on a laptop.
const REFERENCE_HEIGHT = 1080;

/** CSS for the clip at this blur; it needs a size container for `cqh`. The zoom keeps the soft edge off screen. */
export function blurStyle(blur: number): { filter: string; transform: string } | null {
  if (blur <= 0) return null;
  return {
    filter: `blur(${((blur / REFERENCE_HEIGHT) * 100).toFixed(2)}cqh)`,
    transform: `scale(${(1 + (blur * 2.4) / REFERENCE_HEIGHT).toFixed(3)})`,
  };
}

/** How strong an effect is after `elapsed` seconds of play, fading linearly to 0 when it decays. */
export function effectStrength(level: number, decay: boolean, decaySeconds: number, elapsed: number): number {
  if (level <= 0) return 0;
  if (!decay || decaySeconds <= 0) return level;
  return level * Math.max(0, 1 - Math.max(0, elapsed) / decaySeconds);
}

/** A bubble's radius while "Clear over" runs: slow to swell at first, and `cover` at the end. */
export function swollenRadius(usual: number, cover: number, cleared: number): number {
  return usual + Math.max(0, cover - usual) * Math.min(1, Math.max(0, cleared)) ** 3;
}

// Below 2px a "block" is the picture's own pixels, so pixelation is simply off.
const MIN_BLOCK = 2;

export function visibleBlock(pixelate: number): number {
  const size = Math.round(pixelate);
  return size < MIN_BLOCK ? 0 : size;
}
