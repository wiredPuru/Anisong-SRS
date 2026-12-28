import { createError } from "h3";

export const SHOT_MAX_BYTES = 40 * 1024 * 1024;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function isPng(bytes: Uint8Array): boolean {
  return bytes.length > PNG_SIGNATURE.length && PNG_SIGNATURE.every((byte, i) => bytes[i] === byte);
}

/** Pictures the host is waiting for, by the number the display was asked with. */
export function createShotDesk(waitMs: number) {
  const waiting = new Map<number, { resolve: (png: Uint8Array) => void; reject: (error: Error) => void }>();
  return {
    wait(seq: number): Promise<Uint8Array> {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting.delete(seq);
          reject(createError({ statusCode: 504, statusMessage: "The display did not answer. Open it and click Start, then try again." }));
        }, waitMs);
        const done = <T>(finish: (value: T) => void) => (value: T) => {
          clearTimeout(timer);
          waiting.delete(seq);
          finish(value);
        };
        waiting.set(seq, { resolve: done(resolve), reject: done(reject) });
      });
    },
    /** The first display to answer wins; false when nobody is waiting for this one. */
    deliver(seq: number, png: Uint8Array | null): boolean {
      const asked = waiting.get(seq);
      if (!asked) return false;
      if (png && isPng(png)) asked.resolve(png);
      else asked.reject(createError({ statusCode: 502, statusMessage: "The display's browser could not take the picture. Chrome can." }));
      return true;
    },
  };
}

export const shotDesk = createShotDesk(15_000);
