import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { artist, song, songLyrics } from "../db/schema.ts";
import { searchSongLyrics, type LrclibRecord } from "../lib/lrclib.ts";
import { toRomaji } from "./furigana.ts";
import { buildLyricsLines, pickLyricsVersion, type LyricsLine } from "./lyrics.ts";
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

// Null means the song does not exist. Offline and provider trouble are statuses,
// left uncached so a later play tries again.
export async function getSongLyrics(songId: number, clipDurationSec?: number): Promise<LyricsReply | null> {
  const cached = readRow(songId);
  if (cached) return replyFromRow(cached);
  const meta = db
    .select({ title: song.title, titleNative: song.titleNative, artistName: artist.name })
    .from(song)
    .innerJoin(artist, eq(song.artistId, artist.id))
    .where(eq(song.id, songId))
    .get();
  if (!meta) return null;
  const titles = [meta.title, meta.titleNative ?? ""];
  let records: LrclibRecord[];
  try {
    records = await searchSongLyrics(titles, meta.artistName);
  } catch (failure) {
    const offline = failure instanceof OfflineModeError || (failure as { statusCode?: number }).statusCode === 409;
    return emptyReply(songId, offline ? "offline" : "unavailable");
  }
  const picked = pickLyricsVersion(records, titles, clipDurationSec);
  db.insert(songLyrics)
    .values({
      songId,
      lrclibId: picked?.id ?? null,
      syncedLyrics: picked?.syncedLyrics ?? null,
      plainLyrics: picked?.plainLyrics ?? null,
      duration: picked?.duration ?? null,
    })
    .onConflictDoNothing()
    .run();
  const stored = readRow(songId);
  return stored ? replyFromRow(stored) : emptyReply(songId, "unavailable");
}
