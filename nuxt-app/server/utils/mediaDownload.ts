import { existsSync, unlinkSync } from "node:fs";
import { copyFile, open, stat } from "node:fs/promises";
import { join } from "node:path";
import { cachedFilePathIfPresent, runningCacheFetch } from "./streamCache.ts";
import { assertOnline, OfflineModeError } from "./networkMode.ts";
import { stallLimit } from "./stallLimit.ts";

// animethemes.moe blocks Node's default fetch User-Agent with a bare 403; matches server/lib/animethemes.ts.
export const USER_AGENT = "GAQ-SRS/1.0 (personal AMQ study app)";
/** How long a download may go without receiving anything. */
export const DOWNLOAD_TIMEOUT_MS = 30_000;

export function sanitizeSegment(value: string): string {
  const cleaned = value.replace(/[\\/:*?"<>|]/g, "").trim();
  return cleaned.slice(0, 80) || "untitled";
}

function extensionFromUrl(url: string, fallback: string): string {
  try {
    const match = /\.[a-zA-Z0-9]+$/.exec(new URL(url).pathname);
    return match ? match[0] : fallback;
  } catch {
    return fallback;
  }
}

export interface DownloadFilenameInput {
  animeTitleRomaji: string;
  themeSlot: string;
  artistName: string;
  url: string;
  kind: "video" | "audio";
}

export function buildDownloadBaseName(input: DownloadFilenameInput): { baseName: string; ext: string } {
  const ext = extensionFromUrl(input.url, input.kind === "video" ? ".mp4" : ".mp3");
  const baseName = `${sanitizeSegment(input.animeTitleRomaji)} - ${sanitizeSegment(input.themeSlot)} - ${sanitizeSegment(input.artistName)}`;
  return { baseName, ext };
}

export function resolveUniquePath(destDir: string, baseName: string, ext: string): string {
  let candidate = join(destDir, `${baseName}${ext}`);
  let suffix = 2;
  while (existsSync(candidate)) {
    candidate = join(destDir, `${baseName} (${suffix})${ext}`);
    suffix += 1;
  }
  return candidate;
}

const PROGRESS_EVERY_MS = 250;

function isTimeout(err: unknown): boolean {
  return err instanceof Error && err.name === "TimeoutError";
}

export type DownloadProgressEvent =
  | { type: "progress"; loaded: number; total: number }
  | { type: "success"; path: string }
  | { type: "error"; message: string; code?: "OFFLINE_MODE" };

export async function* downloadMediaFile(
  url: string,
  destDir: string,
  baseName: string,
  ext: string,
): AsyncGenerator<DownloadProgressEvent> {
  const destPath = resolveUniquePath(destDir, baseName, ext);

  // Reuse an already-cached copy of this exact remote clip (feature 41's
  // stream cache, populated by playback/prefetch) instead of re-fetching
  // bytes the app already has on disk. Falls through to the network fetch
  // below if there is no cached copy, or the copy itself fails (e.g. the
  // entry was evicted between the check and the copy).
  // One still being fetched for playback is waited for, not fetched a second time.
  let cachedPath = cachedFilePathIfPresent(url);
  const running = cachedPath ? undefined : runningCacheFetch(url);
  if (running) {
    let result: Awaited<typeof running.result> | undefined;
    const settled = running.result.then((value) => { result = value; }, () => { result = { error: "" }; });
    while (!result) {
      if (running.progress.loaded) yield { type: "progress", ...running.progress };
      await Promise.race([settled, new Promise((resolve) => setTimeout(resolve, PROGRESS_EVERY_MS))]);
    }
    if ("path" in result) cachedPath = result.path;
  }
  if (cachedPath) {
    try {
      await copyFile(cachedPath, destPath);
      const { size } = await stat(destPath);
      yield { type: "progress", loaded: size, total: size };
      yield { type: "success", path: destPath };
      return;
    } catch {
      if (existsSync(destPath)) unlinkSync(destPath);
    }
  }

  const limit = stallLimit(DOWNLOAD_TIMEOUT_MS);
  let response: Response;
  try {
    assertOnline();
    response = await fetch(url, {
      headers: { "user-agent": USER_AGENT },
      signal: limit.signal,
    });
  } catch (err) {
    limit.done();
    if (err instanceof OfflineModeError) {
      yield { type: "error", message: err.statusMessage, code: "OFFLINE_MODE" };
      return;
    }
    yield { type: "error", message: isTimeout(err) ? "Download timed out." : "Failed to download the file." };
    return;
  }

  if (!response.ok || !response.body) {
    limit.done();
    yield { type: "error", message: "Failed to download the file." };
    return;
  }

  const total = Number(response.headers.get("content-length")) || 0;
  let loaded = 0;
  const fileHandle = await open(destPath, "w");
  const reader = response.body.getReader();
  let complete = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      limit.alive();
      await fileHandle.write(value);
      loaded += value.byteLength;
      yield { type: "progress", loaded, total };
    }
    complete = true;
  } catch (err) {
    yield { type: "error", message: isTimeout(err) ? "Download timed out." : "Failed to download the file." };
    return;
  } finally {
    // Also reached when whoever asked for the file has gone.
    limit.done();
    await fileHandle.close();
    if (!complete) {
      void reader.cancel().catch(() => {});
      if (existsSync(destPath)) unlinkSync(destPath);
    }
  }

  yield { type: "success", path: destPath };
}
