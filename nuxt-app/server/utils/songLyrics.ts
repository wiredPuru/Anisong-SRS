import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { artist, song, songLyrics } from "../db/schema.ts";
import { getLrclibRecord, searchSongLyrics, type LrclibRecord } from "../lib/lrclib.ts";
import { toRomaji } from "./furigana.ts";
import { buildLyricsLines, pickLyricsVersion, rankLyricsVersions, type LyricsLine } from "./lyrics.ts";
import { OfflineModeError } from "./networkMode.ts";

export type LyricsStatus = "synced" | "plain" | "none" | "offline" | "unavailable";

export interface LyricsReply {
  songId: number;
  status: LyricsStatus;
  lrclibId: number | null;
  durationSec: number | null;
  offsetMs: number;
  lines: LyricsLine[];
}

export interface LyricsVersion {
  lrclibId: number;
  trackName: string;
  artistName: string;
  durationSec: number;
  synced: boolean;
  japanese: boolean;
  titleMatch: boolean;
}

export interface LyricsVersionsReply {
  songId: number;
  status: "ok" | "offline" | "unavailable";
  currentLrclibId: number | null;
  versions: LyricsVersion[];
}

export type ChooseLyricsOutcome =
  | { kind: "ok"; reply: LyricsReply }
  | { kind: "songNotFound" }
  | { kind: "versionNotFound" }
  | { kind: "offline" }
  | { kind: "unavailable" };

type SongLyricsRow = typeof songLyrics.$inferSelect;

const MAX_CLIP_SECONDS = 3600;

export function parseLyricsQuery(
  query: Record<string, unknown>,
): { songId: number; clipDurationSec?: number } | { error: string } {
  const songId = Number(query.songId);
  if (typeof query.songId !== "string" || !Number.isInteger(songId) || songId <= 0) {
    return { error: "songId must be a positive integer." };
  }
  const duration = Number(query.duration);
  const valid = typeof query.duration === "string" && Number.isFinite(duration) && duration > 0 && duration <= MAX_CLIP_SECONDS;
  return valid ? { songId, clipDurationSec: duration } : { songId };
}

const MAX_OFFSET_MS = 30_000;
const OFFSET_STEP_MS = 500;

function positiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function bodyRecord(body: unknown): Record<string, unknown> {
  return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
}

export function parseLyricsVersionBody(body: unknown): { songId: number; lrclibId: number | null } | { error: string } {
  const { songId, lrclibId } = bodyRecord(body);
  if (!positiveInteger(songId)) return { error: "songId must be a positive integer." };
  if (lrclibId !== null && !positiveInteger(lrclibId)) return { error: "lrclibId must be a positive integer or null." };
  return { songId, lrclibId };
}

export function parseLyricsOffsetBody(body: unknown): { songId: number; offsetMs: number } | { error: string } {
  const { songId, offsetMs } = bodyRecord(body);
  if (!positiveInteger(songId)) return { error: "songId must be a positive integer." };
  if (typeof offsetMs !== "number" || !Number.isInteger(offsetMs) || offsetMs % OFFSET_STEP_MS !== 0 || Math.abs(offsetMs) > MAX_OFFSET_MS) {
    return { error: "offsetMs must be a multiple of 500 between -30000 and 30000." };
  }
  return { songId, offsetMs };
}

function emptyReply(songId: number, status: LyricsStatus): LyricsReply {
  return { songId, status, lrclibId: null, durationSec: null, offsetMs: 0, lines: [] };
}

// A converter failure should cost the romaji line, not the lyrics.
async function safeRomaji(text: string): Promise<string | null> {
  try {
    return await toRomaji(text);
  } catch {
    return null;
  }
}

async function replyFromRow(row: SongLyricsRow): Promise<LyricsReply> {
  if (row.syncedLyrics === null && row.plainLyrics === null) {
    return { ...emptyReply(row.songId, "none"), offsetMs: row.offsetMs };
  }
  const built = await buildLyricsLines(row, safeRomaji);
  return {
    songId: row.songId,
    status: built.synced ? "synced" : "plain",
    lrclibId: row.lrclibId,
    durationSec: row.duration,
    offsetMs: row.offsetMs,
    lines: built.lines,
  };
}

function readRow(songId: number): SongLyricsRow | undefined {
  return db.select().from(songLyrics).where(eq(songLyrics.songId, songId)).get();
}

function readSongMeta(songId: number) {
  const meta = db
    .select({ title: song.title, titleNative: song.titleNative, artistName: artist.name })
    .from(song)
    .innerJoin(artist, eq(song.artistId, artist.id))
    .where(eq(song.id, songId))
    .get();
  return meta ? { titles: [meta.title, meta.titleNative ?? ""], artistName: meta.artistName } : null;
}

function isOfflineFailure(failure: unknown): boolean {
  return failure instanceof OfflineModeError || (failure as { statusCode?: number }).statusCode === 409;
}

function storedValues(picked: LrclibRecord | null) {
  return {
    lrclibId: picked?.id ?? null,
    syncedLyrics: picked?.syncedLyrics ?? null,
    plainLyrics: picked?.plainLyrics ?? null,
    duration: picked?.duration ?? null,
  };
}

// Null means the song does not exist. Offline and provider trouble are statuses,
// left uncached so a later play tries again.
export async function getSongLyrics(songId: number, clipDurationSec?: number): Promise<LyricsReply | null> {
  const cached = readRow(songId);
  if (cached) return replyFromRow(cached);
  const meta = readSongMeta(songId);
  if (!meta) return null;
  let records: LrclibRecord[];
  try {
    records = await searchSongLyrics(meta.titles, meta.artistName);
  } catch (failure) {
    return emptyReply(songId, isOfflineFailure(failure) ? "offline" : "unavailable");
  }
  const picked = pickLyricsVersion(records, meta.titles, clipDurationSec);
  db.insert(songLyrics).values({ songId, ...storedValues(picked) }).onConflictDoNothing().run();
  const stored = readRow(songId);
  return stored ? replyFromRow(stored) : emptyReply(songId, "unavailable");
}

// A live search every time: the list exists to find a better version than the cached one.
export async function listLyricsVersions(songId: number, clipDurationSec?: number): Promise<LyricsVersionsReply | null> {
  const meta = readSongMeta(songId);
  if (!meta) return null;
  const currentLrclibId = readRow(songId)?.lrclibId ?? null;
  let records: LrclibRecord[];
  try {
    records = await searchSongLyrics(meta.titles, meta.artistName);
  } catch (failure) {
    return { songId, status: isOfflineFailure(failure) ? "offline" : "unavailable", currentLrclibId, versions: [] };
  }
  const versions = rankLyricsVersions(records, meta.titles, clipDurationSec).map(({ candidate, titleMatch, synced, japanese }) => ({
    lrclibId: candidate.id,
    trackName: candidate.trackName,
    artistName: candidate.artistName,
    durationSec: candidate.duration,
    synced,
    japanese,
    titleMatch,
  }));
  return { songId, status: "ok", currentLrclibId, versions };
}

// Another version has its own timing, so the offset starts again at 0. A null id
// records that no version fits.
export async function chooseLyricsVersion(songId: number, lrclibId: number | null): Promise<ChooseLyricsOutcome> {
  if (!readSongMeta(songId)) return { kind: "songNotFound" };
  let picked: LrclibRecord | null = null;
  if (lrclibId !== null) {
    try {
      picked = await getLrclibRecord(lrclibId);
    } catch (failure) {
      return { kind: isOfflineFailure(failure) ? "offline" : "unavailable" };
    }
    if (!picked) return { kind: "versionNotFound" };
  }
  const values = { ...storedValues(picked), offsetMs: 0, fetchedAt: new Date() };
  db.insert(songLyrics)
    .values({ songId, ...values })
    .onConflictDoUpdate({ target: songLyrics.songId, set: values })
    .run();
  const stored = readRow(songId);
  return stored ? { kind: "ok", reply: await replyFromRow(stored) } : { kind: "unavailable" };
}

// Null when the song has no lyrics row to shift.
export async function setLyricsOffset(songId: number, offsetMs: number): Promise<LyricsReply | null> {
  const updated = db.update(songLyrics).set({ offsetMs }).where(eq(songLyrics.songId, songId)).returning().get();
  return updated ? replyFromRow(updated) : null;
}
