import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, song, songLyrics } from "../db/schema.ts";
import { downloadKaramoeAss, searchKaramoeTitles, type KaramoeRecord } from "../lib/karamoe.ts";
import { getLrclibRecord, searchSongLyrics, type LrclibRecord } from "../lib/lrclib.ts";
import { toRomaji } from "./furigana.ts";
import { karaokeLyricsLines, parseKaraokeAss } from "./karaokeAss.ts";
import { pickKaraoke, rankKaraokeVersions, type KaraokeTarget } from "./karaokeMatch.ts";
import { buildLyricsLines, pickLyricsVersion, rankLyricsVersions, type LyricsLine } from "./lyrics.ts";
import { OfflineModeError } from "./networkMode.ts";
import { themeSlotType } from "./themeSlot.ts";

export type LyricsStatus = "synced" | "plain" | "none" | "offline" | "unavailable";

export type LyricsSource = "lrclib" | "karamoe";

export interface LyricsReply {
  songId: number;
  status: LyricsStatus;
  source: LyricsSource;
  lrclibId: number | null;
  karamoeKid: string | null;
  durationSec: number | null;
  offsetMs: number;
  lines: LyricsLine[];
}

export type VersionsStatus = "ok" | "offline" | "unavailable";

export type LyricsVersion =
  | {
      source: "lrclib";
      lrclibId: number;
      trackName: string;
      artistName: string;
      durationSec: number;
      synced: boolean;
      japanese: boolean;
      titleMatch: boolean;
    }
  | {
      source: "karamoe";
      karamoeKid: string;
      trackName: string;
      artistName: string;
      durationSec: number | null;
      titleMatch: boolean;
    };

export interface LyricsVersionsReply {
  songId: number;
  lrclibStatus: VersionsStatus;
  karamoeStatus: VersionsStatus;
  currentSource: LyricsSource | null;
  currentLrclibId: number | null;
  currentKaramoeKid: string | null;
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

export type LyricsVersionChoice = { songId: number; lrclibId: number | null } | { songId: number; karamoeKid: string };

const MAX_KID_LENGTH = 64;

export function parseLyricsVersionBody(body: unknown): LyricsVersionChoice | { error: string } {
  const record = bodyRecord(body);
  const { songId, lrclibId, karamoeKid } = record;
  if (!positiveInteger(songId)) return { error: "songId must be a positive integer." };
  if ("lrclibId" in record && "karamoeKid" in record) return { error: "Send lrclibId or karamoeKid, not both." };
  if ("karamoeKid" in record) {
    if (typeof karamoeKid !== "string" || karamoeKid.trim() === "" || karamoeKid.length > MAX_KID_LENGTH) {
      return { error: "karamoeKid must be a non-empty string of at most 64 characters." };
    }
    return { songId, karamoeKid };
  }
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
  return { songId, status, source: "lrclib", lrclibId: null, karamoeKid: null, durationSec: null, offsetMs: 0, lines: [] };
}

// A converter failure should cost the romaji line, not the lyrics.
async function safeRomaji(text: string): Promise<string | null> {
  try {
    return await toRomaji(text);
  } catch {
    return null;
  }
}

function karaokeReply(row: SongLyricsRow): LyricsReply {
  const lines = karaokeLyricsLines(parseKaraokeAss(row.karaokeAss ?? ""));
  return {
    songId: row.songId,
    status: lines.length ? "synced" : "none",
    source: "karamoe",
    lrclibId: null,
    karamoeKid: row.karamoeKid,
    durationSec: row.duration,
    offsetMs: row.offsetMs,
    lines,
  };
}

async function replyFromRow(row: SongLyricsRow): Promise<LyricsReply> {
  if (row.source === "karamoe") return karaokeReply(row);
  if (row.syncedLyrics === null && row.plainLyrics === null) {
    return { ...emptyReply(row.songId, "none"), offsetMs: row.offsetMs };
  }
  const built = await buildLyricsLines(row, safeRomaji);
  return {
    songId: row.songId,
    status: built.synced ? "synced" : "plain",
    source: "lrclib",
    lrclibId: row.lrclibId,
    karamoeKid: null,
    durationSec: row.duration,
    offsetMs: row.offsetMs,
    lines: built.lines,
  };
}

function readRow(songId: number): SongLyricsRow | undefined {
  return db.select().from(songLyrics).where(eq(songLyrics.songId, songId)).get();
}

interface SongMeta {
  titles: string[];
  artistName: string;
  aniListId: number;
  themeSlot: string;
}

function readSongMeta(songId: number): SongMeta | null {
  const meta = db
    .select({
      title: song.title,
      titleNative: song.titleNative,
      themeSlot: song.themeSlot,
      artistName: artist.name,
      aniListId: anime.aniListId,
    })
    .from(song)
    .innerJoin(artist, eq(song.artistId, artist.id))
    .innerJoin(anime, eq(song.animeId, anime.id))
    .where(eq(song.id, songId))
    .get();
  return meta
    ? { titles: [meta.title, meta.titleNative ?? ""], artistName: meta.artistName, aniListId: meta.aniListId, themeSlot: meta.themeSlot }
    : null;
}

function isOfflineFailure(failure: unknown): boolean {
  return failure instanceof OfflineModeError || (failure as { statusCode?: number }).statusCode === 409;
}

// Each writer replaces every content column, so a row never mixes two sources.
export function storedValues(picked: LrclibRecord | null) {
  return {
    source: "lrclib" as const,
    lrclibId: picked?.id ?? null,
    syncedLyrics: picked?.syncedLyrics ?? null,
    plainLyrics: picked?.plainLyrics ?? null,
    duration: picked?.duration ?? null,
    karamoeKid: null,
    karaokeAss: null,
  };
}

// Another source's offset belonged to other timing, so it starts again at 0.
export function karaokeStoredValues(record: KaramoeRecord, ass: string, checkedAt: Date) {
  return {
    source: "karamoe" as const,
    lrclibId: null,
    syncedLyrics: null,
    plainLyrics: null,
    duration: record.durationSec,
    karamoeKid: record.kid,
    karaokeAss: ass,
    offsetMs: 0,
    karamoeCheckedAt: checkedAt,
  };
}

export function karamoeCheckedStamp(checkedAt: Date) {
  return { karamoeCheckedAt: checkedAt };
}

type KaraokeLookup = { kind: "found"; record: KaramoeRecord; ass: string } | { kind: "none" } | { kind: "failed" };

// Any kara.moe trouble is "failed": the caller falls back to LRCLIB and leaves
// the song unstamped, so a later play asks kara.moe again.
async function findKaraoke(meta: SongMeta, clipDurationSec?: number): Promise<KaraokeLookup> {
  try {
    const records = await searchKaramoeTitles(meta.titles);
    const picked = pickKaraoke(records, karaokeTarget(meta, clipDurationSec));
    if (!picked?.lyricsFile) return { kind: "none" };
    const ass = await downloadKaramoeAss(picked.lyricsFile);
    if (ass === null || karaokeLyricsLines(parseKaraokeAss(ass)).length === 0) return { kind: "none" };
    return { kind: "found", record: picked, ass };
  } catch {
    return { kind: "failed" };
  }
}

function storeKaraoke(songId: number, record: KaramoeRecord, ass: string): void {
  const now = new Date();
  const values = { ...karaokeStoredValues(record, ass, now), fetchedAt: now };
  db.insert(songLyrics).values({ songId, ...values }).onConflictDoUpdate({ target: songLyrics.songId, set: values }).run();
}

// Null means the song does not exist. kara.moe is asked first, once per song,
// including songs cached from LRCLIB before it was a source. Offline and
// provider trouble are statuses, left uncached so a later play tries again.
export async function getSongLyrics(songId: number, clipDurationSec?: number): Promise<LyricsReply | null> {
  const cached = readRow(songId);
  if (cached && cached.karamoeCheckedAt !== null) return replyFromRow(cached);
  const meta = readSongMeta(songId);
  if (!meta) return cached ? replyFromRow(cached) : null;
  const karaoke = await findKaraoke(meta, clipDurationSec);
  if (karaoke.kind === "found") {
    storeKaraoke(songId, karaoke.record, karaoke.ass);
    const stored = readRow(songId);
    return stored ? replyFromRow(stored) : emptyReply(songId, "unavailable");
  }
  const stamp = karaoke.kind === "none" ? karamoeCheckedStamp(new Date()) : {};
  if (cached) {
    if (karaoke.kind === "none") db.update(songLyrics).set(stamp).where(eq(songLyrics.songId, songId)).run();
    return replyFromRow(cached);
  }
  let records: LrclibRecord[];
  try {
    records = await searchSongLyrics(meta.titles, meta.artistName);
  } catch (failure) {
    return emptyReply(songId, isOfflineFailure(failure) ? "offline" : "unavailable");
  }
  const picked = pickLyricsVersion(records, meta.titles, clipDurationSec);
  db.insert(songLyrics).values({ songId, ...storedValues(picked), ...stamp }).onConflictDoNothing().run();
  const stored = readRow(songId);
  return stored ? replyFromRow(stored) : emptyReply(songId, "unavailable");
}

function karaokeTarget(meta: SongMeta, clipDurationSec?: number): KaraokeTarget {
  return { aniListId: meta.aniListId, slotType: themeSlotType(meta.themeSlot), titles: meta.titles, clipDurationSec };
}

function failureStatus(failure: unknown): VersionsStatus {
  return isOfflineFailure(failure) ? "offline" : "unavailable";
}

async function lrclibVersions(meta: SongMeta, clipDurationSec?: number): Promise<{ status: VersionsStatus; versions: LyricsVersion[] }> {
  let records: LrclibRecord[];
  try {
    records = await searchSongLyrics(meta.titles, meta.artistName);
  } catch (failure) {
    return { status: failureStatus(failure), versions: [] };
  }
  const versions = rankLyricsVersions(records, meta.titles, clipDurationSec).map(
    ({ candidate, titleMatch, synced, japanese }): LyricsVersion => ({
      source: "lrclib",
      lrclibId: candidate.id,
      trackName: candidate.trackName,
      artistName: candidate.artistName,
      durationSec: candidate.duration,
      synced,
      japanese,
      titleMatch,
    }),
  );
  return { status: "ok", versions };
}

async function karamoeVersions(meta: SongMeta, clipDurationSec?: number): Promise<{ status: VersionsStatus; versions: LyricsVersion[] }> {
  let records: KaramoeRecord[];
  try {
    records = await searchKaramoeTitles(meta.titles);
  } catch (failure) {
    return { status: failureStatus(failure), versions: [] };
  }
  const versions = rankKaraokeVersions(records, karaokeTarget(meta, clipDurationSec)).map(
    ({ record, titleMatch }): LyricsVersion => ({
      source: "karamoe",
      karamoeKid: record.kid,
      trackName: record.titles[0] ?? meta.titles[0] ?? "",
      artistName: record.singers.join(", "),
      durationSec: record.durationSec,
      titleMatch,
    }),
  );
  return { status: "ok", versions };
}

// A live search every time: the list exists to find a better version than the
// cached one. Each source fails on its own, so one outage never hides the other.
export async function listLyricsVersions(songId: number, clipDurationSec?: number): Promise<LyricsVersionsReply | null> {
  const meta = readSongMeta(songId);
  if (!meta) return null;
  const row = readRow(songId);
  const [karamoe, lrclib] = await Promise.all([karamoeVersions(meta, clipDurationSec), lrclibVersions(meta, clipDurationSec)]);
  return {
    songId,
    lrclibStatus: lrclib.status,
    karamoeStatus: karamoe.status,
    currentSource: row?.source ?? null,
    currentLrclibId: row?.lrclibId ?? null,
    currentKaramoeKid: row?.karamoeKid ?? null,
    versions: [...karamoe.versions, ...lrclib.versions],
  };
}

// Another version has its own timing, so the offset starts again at 0. A null id
// records that no version fits. The kara.moe stamp keeps a song the user moved to
// LRCLIB there.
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
  const now = new Date();
  const values = { ...storedValues(picked), ...karamoeCheckedStamp(now), offsetMs: 0, fetchedAt: now };
  db.insert(songLyrics)
    .values({ songId, ...values })
    .onConflictDoUpdate({ target: songLyrics.songId, set: values })
    .run();
  const stored = readRow(songId);
  return stored ? { kind: "ok", reply: await replyFromRow(stored) } : { kind: "unavailable" };
}

// The kid is looked up in the song's own search results rather than trusted, so
// only a karaoke the Fix list could offer can be stored.
export async function chooseKaraokeVersion(songId: number, karamoeKid: string): Promise<ChooseLyricsOutcome> {
  const meta = readSongMeta(songId);
  if (!meta) return { kind: "songNotFound" };
  let ass: string | null;
  let record: KaramoeRecord | undefined;
  try {
    const records = await searchKaramoeTitles(meta.titles);
    record = rankKaraokeVersions(records, karaokeTarget(meta)).find((entry) => entry.record.kid === karamoeKid)?.record;
    if (!record?.lyricsFile) return { kind: "versionNotFound" };
    ass = await downloadKaramoeAss(record.lyricsFile);
  } catch (failure) {
    return { kind: isOfflineFailure(failure) ? "offline" : "unavailable" };
  }
  if (ass === null || karaokeLyricsLines(parseKaraokeAss(ass)).length === 0) return { kind: "versionNotFound" };
  storeKaraoke(songId, record, ass);
  const stored = readRow(songId);
  return stored ? { kind: "ok", reply: await replyFromRow(stored) } : { kind: "unavailable" };
}

// Null when the song has no lyrics row to shift.
export async function setLyricsOffset(songId: number, offsetMs: number): Promise<LyricsReply | null> {
  const updated = db.update(songLyrics).set({ offsetMs }).where(eq(songLyrics.songId, songId)).returning().get();
  return updated ? replyFromRow(updated) : null;
}
