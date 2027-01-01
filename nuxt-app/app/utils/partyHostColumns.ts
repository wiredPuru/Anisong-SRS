export type ColumnShares = [number, number, number];

export const DEFAULT_COLUMN_SHARES: ColumnShares = [1 / 3, 1 / 3, 1 / 3];
export const MIN_HOST_COLUMN_PX = 260;

function isShares(value: unknown): value is ColumnShares {
  return Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === "number" && Number.isFinite(n) && n > 0);
}

const sumOf = (shares: readonly number[]) => shares.reduce((sum, share) => sum + share, 0);

function normalize<T extends number[]>(shares: T): T {
  const total = sumOf(shares);
  return shares.map((share) => share / total) as T;
}

/** A stored layout is only a hint: anything but three positive numbers means equal columns. */
export function parseStoredShares(raw: string | null): ColumnShares {
  if (!raw) return [...DEFAULT_COLUMN_SHARES];
  try {
    const value: unknown = JSON.parse(raw);
    return isShares(value) ? normalize(value) : [...DEFAULT_COLUMN_SHARES];
  } catch {
    return [...DEFAULT_COLUMN_SHARES];
  }
}

/** Keeps every column on screen at least the minimum width; equal columns when they cannot all fit. */
export function clampShares<T extends number[]>(shares: T, areaWidth: number): T {
  if (!(areaWidth >= MIN_HOST_COLUMN_PX * shares.length)) return shares.map(() => 1 / shares.length) as T;
  const min = MIN_HOST_COLUMN_PX / areaWidth;
  const raised = normalize(shares).map((share) => Math.max(min, share));
  // Raising a narrow column takes the extra from the others in proportion to their slack.
  const excess = raised.reduce((sum, share) => sum + share, 0) - 1;
  const slack = raised.reduce((sum, share) => sum + (share - min), 0);
  return raised.map((share) => share - (slack > 0 ? (excess * (share - min)) / slack : 0)) as T;
}

/**
 * Moves the divider after column `divider` to `x`, measured in pixels from the
 * left of the column area. Only the two neighbouring columns change.
 */
export function moveDivider<T extends number[]>(shares: T, divider: number, x: number, areaWidth: number): T {
  if (!(areaWidth >= MIN_HOST_COLUMN_PX * shares.length) || !Number.isFinite(x)) return shares;
  const min = MIN_HOST_COLUMN_PX / areaWidth;
  const start = sumOf(shares.slice(0, divider));
  const pairTotal = shares[divider]! + shares[divider + 1]!;
  const left = Math.min(pairTotal - min, Math.max(min, x / areaWidth - start));
  const next = [...shares] as T;
  next[divider] = left;
  next[divider + 1] = pairTotal - left;
  return next;
}

/** The widths of only the columns on screen, adding up to one. */
export function shownShares(shares: ColumnShares, shown: readonly number[]): number[] {
  return normalize(shown.map((index) => shares[index]!));
}

/** Puts widths of the columns on screen back among all three; a column off the screen keeps its own. */
export function withShownShares(shares: ColumnShares, shown: readonly number[], widths: readonly number[]): ColumnShares {
  const total = sumOf(shown.map((index) => shares[index]!));
  return shares.map((share, index) => (shown.includes(index) ? widths[shown.indexOf(index)]! * total : share)) as ColumnShares;
}
