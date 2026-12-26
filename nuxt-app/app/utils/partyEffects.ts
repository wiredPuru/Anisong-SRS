// Strengths are pixels on a 1080-line screen. In share-of-height terms the same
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

/** A block size as it should be on a screen this tall. */
export function scaledBlockSize(block: number, height: number): number {
  return Math.max(1, (block * height) / REFERENCE_HEIGHT);
}

/** How strong an effect is after `elapsed` seconds of play, fading linearly to 0 when it decays. */
export function effectStrength(level: number, decay: boolean, decaySeconds: number, elapsed: number): number {
  if (level <= 0) return 0;
  if (!decay || decaySeconds <= 0) return level;
  return level * Math.max(0, 1 - Math.max(0, elapsed) / decaySeconds);
}

// Below 2px a "block" is the picture's own pixels, so pixelation is simply off.
const MIN_BLOCK = 2;

export function pixelBlockSize(pixelate: number, decay: boolean, decaySeconds: number, elapsed: number): number {
  const size = Math.round(effectStrength(pixelate, decay, decaySeconds, elapsed));
  return size < MIN_BLOCK ? 0 : size;
}
