export interface ImportOneResult {
  title: string;
  added: number;
  alreadyAdded: number;
  skipped: number;
  // Only present when the import ran with a deck target.
  addedToDeck?: number;
  // Repeats and other versions the run was told to skip.
  leftOut?: number;
}

export interface ImportBatchProgress {
  done: number;
  total: number;
  added: number;
  addedToDeck: number;
  failed: number;
  empty: number;
  leftOut: number;
  current: string | null;
}

/** How many shows `prepare` is given at a time. */
export const PREPARE_SIZE = 50;

export interface ImportBatchOptions {
  shouldStop?: () => boolean;
  onProgress?: (progress: ImportBatchProgress) => void;
  /** Called with the shows coming next, to look them up together. A failure costs time, not shows. */
  prepare?: (aniListIds: number[]) => Promise<unknown>;
  onShow?: (aniListId: number, result: ImportOneResult | null) => void;
  /** How long to wait before each new try of a show whose song sites are busy, in milliseconds. */
  retryWaits?: number[];
  onWait?: (waiting: boolean) => void;
}

export interface ImportBatchResult extends ImportBatchProgress {
  cancelled: boolean;
}

const isBusy = (error: unknown) => (error as { statusCode?: unknown } | null)?.statusCode === 503;
const STOP_CHECK_MS = 250;

async function waitUnlessStopped(ms: number, options: ImportBatchOptions) {
  options.onWait?.(true);
  for (let left = ms; left > 0 && !options.shouldStop?.(); left -= STOP_CHECK_MS) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(left, STOP_CHECK_MS)));
  }
  options.onWait?.(false);
}

/**
 * Imports anime one at a time; a failure is counted and skipped, never fatal.
 * `lastTry` tells importOne to make do with whichever sites answer: there are no
 * waits left, and one show that used them all up spends them for the whole run.
 */
export async function importAnimeBatch(
  aniListIds: number[],
  importOne: (aniListId: number, lastTry: boolean) => Promise<ImportOneResult>,
  options: ImportBatchOptions = {},
): Promise<ImportBatchResult> {
  const progress: ImportBatchProgress = { done: 0, total: aniListIds.length, added: 0, addedToDeck: 0, failed: 0, empty: 0, leftOut: 0, current: null };
  let cancelled = false;
  let waits = options.retryWaits ?? [];
  const importPatiently = async (aniListId: number) => {
    for (const wait of waits) {
      try {
        return await importOne(aniListId, false);
      } catch (error) {
        if (!isBusy(error)) throw error;
      }
      await waitUnlessStopped(wait, options);
      if (options.shouldStop?.()) return null;
    }
    waits = [];
    return await importOne(aniListId, true);
  };
  for (const [index, aniListId] of aniListIds.entries()) {
    if (options.shouldStop?.()) {
      cancelled = true;
      break;
    }
    progress.current = `#${aniListId}`;
    options.onProgress?.({ ...progress });
    if (index % PREPARE_SIZE === 0) await options.prepare?.(aniListIds.slice(index, index + PREPARE_SIZE)).catch(() => {});
    try {
      const result = await importPatiently(aniListId);
      if (!result) {
        cancelled = true;
        break;
      }
      progress.current = result.title;
      progress.added += result.added;
      progress.addedToDeck += result.addedToDeck ?? 0;
      progress.leftOut += result.leftOut ?? 0;
      if (result.added + result.alreadyAdded === 0) progress.empty += 1;
      options.onShow?.(aniListId, result);
    } catch {
      progress.failed += 1;
      options.onShow?.(aniListId, null);
    }
    progress.done += 1;
    options.onProgress?.({ ...progress });
  }
  progress.current = null;
  return { ...progress, cancelled };
}
