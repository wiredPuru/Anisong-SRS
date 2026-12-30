import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, renameSync, statSync, unlinkSync, utimesSync } from "node:fs";
import { open } from "node:fs/promises";
import { dirname, join } from "node:path";
import { resolveDbPath } from "../db/dataDir.ts";
import { getStreamCacheMaxBytes } from "./mediaLibrary.ts";
import { DOWNLOAD_TIMEOUT_MS, USER_AGENT } from "./mediaDownload.ts";
import { stallLimit } from "./stallLimit.ts";
import { assertOnline } from "./networkMode.ts";

// Lives alongside the DB and the seeded "themes" library folder, both of
// which already relocate to GAQ_SRS_DATA_DIR in a packaged build (feature
// 48a) - reuses dataDir.ts's plain path helper rather than importing the DB
// client module, so this stays a fs-only utility with no SQLite dependency.
const CACHE_DIR = join(dirname(resolveDbPath(process.env, process.cwd())), "stream-cache");

// How long an oversized (bigger than the configured cap) fetch is left on
// disk after being served once, before its temp file is cleaned up - long
// enough to outlast the response stream reading it.
const EPHEMERAL_CLEANUP_DELAY_MS = 30_000;

export function getStreamCacheDir(): string {
  return CACHE_DIR;
}

function ensureCacheDir(): void {
  if (!existsSync(CACHE_DIR)) {
    mkdirSync(CACHE_DIR, { recursive: true });
  }
}

function cacheKey(url: string): string {
  return createHash("sha256").update(url).digest("hex");
}

function extensionFromUrl(url: string): string {
  const match = /\.[a-zA-Z0-9]+$/.exec(new URL(url).pathname);
  return match ? match[0] : "";
}

function cachedPathFor(url: string): string {
  return join(CACHE_DIR, `${cacheKey(url)}${extensionFromUrl(url)}`);
}

// The two providers whose clips a card can reference remotely. Keeping this a
// strict allowlist is what stops /api/media/stream and /api/media/prefetch from
// working as an open URL proxy for anything a request names.
export const ALLOWED_MEDIA_DOMAINS = ["animethemes.moe", "animemusicquiz.com"];

export function parseAllowedStreamUrl(url: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const isAllowedHost = ALLOWED_MEDIA_DOMAINS.some((domain) =>
    parsed.hostname === domain || parsed.hostname.endsWith(`.${domain}`));
  return parsed.protocol === "https:" && isAllowedHost ? parsed : null;
}

function touchAccess(path: string): void {
  try {
    utimesSync(path, new Date(), statSync(path).mtime);
  } catch {
    // best-effort - a failed atime touch just makes this file look older than
    // it is for eviction purposes, not a functional problem.
  }
}

interface FetchProgress {
  loaded: number;
  total: number;
}

function isTimeout(err: unknown): boolean {
  return err instanceof Error && err.name === "TimeoutError";
}

async function fetchToTempFile(url: string, tempPath: string, progress: FetchProgress): Promise<{ size: number } | { error: string }> {
  assertOnline();
  const limit = stallLimit(DOWNLOAD_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "user-agent": USER_AGENT },
      signal: limit.signal,
    });
  } catch (err) {
    limit.done();
    return { error: isTimeout(err) ? "Fetch timed out." : "Failed to fetch the file." };
  }

  if (!response.ok || !response.body) {
    limit.done();
    return { error: "Failed to fetch the file." };
  }

  progress.total = Number(response.headers.get("content-length")) || 0;
  const fileHandle = await open(tempPath, "w");
  const reader = response.body.getReader();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      limit.alive();
      await fileHandle.write(value);
      progress.loaded += value.byteLength;
    }
  } catch (err) {
    await fileHandle.close();
    if (existsSync(tempPath)) unlinkSync(tempPath);
    return { error: isTimeout(err) ? "Fetch timed out." : "Failed to fetch the file." };
  } finally {
    limit.done();
  }

  await fileHandle.close();
  return { size: statSync(tempPath).size };
}

async function fetchAndCache(url: string, destPath: string, progress: FetchProgress): Promise<{ path: string } | { error: string }> {
  const tempPath = `${destPath}.tmp-${process.pid}-${Date.now()}`;
  const result = await fetchToTempFile(url, tempPath, progress);
  if ("error" in result) return result;

  const maxBytes = getStreamCacheMaxBytes();
  if (result.size > maxBytes) {
    // Bigger than the whole configured cache - serve it once without
    // persisting it, then clean up the temp file after a delay generous
    // enough to outlast the response stream reading it.
    setTimeout(() => {
      if (existsSync(tempPath)) unlinkSync(tempPath);
    }, EPHEMERAL_CLEANUP_DELAY_MS).unref();
    return { path: tempPath };
  }

  renameSync(tempPath, destPath);
  enforceStreamCacheQuota();
  return { path: destPath };
}

interface CacheFetch {
  result: Promise<{ path: string } | { error: string }>;
  progress: FetchProgress;
}

const inFlight = new Map<string, CacheFetch>();

/** The fetch already bringing this clip in for playback, so a download can wait for it instead of fetching it twice. */
export function runningCacheFetch(url: string): CacheFetch | undefined {
  return inFlight.get(cacheKey(url));
}

export async function resolveCachedPath(url: string): Promise<{ path: string } | { error: string }> {
  ensureCacheDir();
  const destPath = cachedPathFor(url);

  if (existsSync(destPath) && statSync(destPath).isFile()) {
    touchAccess(destPath);
    return Promise.resolve({ path: destPath });
  }

  assertOnline();
  const key = cacheKey(url);
  const existing = inFlight.get(key);
  if (existing) return existing.result;

  const progress: FetchProgress = { loaded: 0, total: 0 };
  const result = fetchAndCache(url, destPath, progress).finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, { result, progress });
  return result;
}

// Peek-only lookup, never fetches. Lets a caller reuse an already-cached
// remote clip (e.g. one played back before being downloaded) instead of
// re-fetching bytes the app already has on disk.
export function cachedFilePathIfPresent(url: string): string | null {
  if (!parseAllowedStreamUrl(url)) return null;
  ensureCacheDir();
  const destPath = cachedPathFor(url);
  if (!existsSync(destPath) || !statSync(destPath).isFile()) return null;
  touchAccess(destPath);
  return destPath;
}

// Presence check that, unlike cachedFilePathIfPresent, leaves the file's access
// time alone, so scanning the library never changes what quota eviction drops.
export function isStreamCached(url: string): boolean {
  if (!parseAllowedStreamUrl(url)) return false;
  ensureCacheDir();
  const destPath = cachedPathFor(url);
  return existsSync(destPath) && statSync(destPath).isFile();
}

// Best-effort, like local file cleanup on card delete: a file mid-stream that
// the OS refuses to unlink just waits for quota eviction instead.
export function removeCachedStream(url: string): boolean {
  if (!parseAllowedStreamUrl(url)) return false;
  const path = cachedPathFor(url);
  try {
    if (!existsSync(path)) return false;
    unlinkSync(path);
    return true;
  } catch {
    return false;
  }
}

export function enforceStreamCacheQuota(): void {
  ensureCacheDir();
  const maxBytes = getStreamCacheMaxBytes();

  const entries = readdirSync(CACHE_DIR)
    .filter((name) => !name.includes(".tmp-"))
    .map((name) => {
      const path = join(CACHE_DIR, name);
      const stats = statSync(path);
      return { path, size: stats.size, atimeMs: stats.atime.getTime() };
    });

  let total = entries.reduce((sum, entry) => sum + entry.size, 0);
  if (total <= maxBytes) return;

  const oldestFirst = entries.sort((a, b) => a.atimeMs - b.atimeMs);
  for (const entry of oldestFirst) {
    if (total <= maxBytes) break;
    try {
      unlinkSync(entry.path);
      total -= entry.size;
    } catch {
      // best-effort - move on to the next candidate
    }
  }
}
