import { existsSync, mkdirSync, statSync } from "node:fs";
import { isAbsolute, join, normalize, relative } from "node:path";
import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { mediaLibrarySettings } from "../db/schema.ts";
import { parseAfterAnswer, parseAnswerCardTheme, type AfterAnswer, type AnswerCardTheme } from "./afterAnswer.ts";
import { isClipSource, type ClipSource } from "./clipSource.ts";

const SETTINGS_ID = 1;

export function normalizeFolderPath(rawPath: string): string {
  const trimmed = rawPath.trim();
  const normalized = normalize(trimmed);
  if (normalized.length > 1 && (normalized.endsWith("/") || normalized.endsWith("\\"))) {
    return normalized.slice(0, -1);
  }
  return normalized;
}

function validateFolderPath(candidate: string): string | null {
  if (!isAbsolute(candidate)) {
    return "Path must be absolute.";
  }
  if (!existsSync(candidate)) {
    return "Path does not exist.";
  }
  if (!statSync(candidate).isDirectory()) {
    return "Path is not a directory.";
  }
  return null;
}

function saveLibraryPaths(libraryPaths: string[]): void {
  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, libraryPaths })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { libraryPaths } })
    .run();
}

export function getLibraryPaths(): string[] {
  const row = db
    .select()
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.libraryPaths ?? [];
}

export function getDefaultDownloadFolder(): string | null {
  const row = db
    .select()
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  if (row?.defaultDownloadFolder) return row.defaultDownloadFolder;
  // settings.vue shows "Downloads will go to <path>" as soon as there's
  // exactly one library folder, without an explicit pick step - honor that
  // implied default here instead of leaving it unset until a second folder
  // forces the picker to appear.
  const libraryPaths = row?.libraryPaths ?? [];
  return libraryPaths.length === 1 ? (libraryPaths[0] ?? null) : null;
}

export function setDefaultDownloadFolder(rawPath: string): { error: string } | { defaultDownloadFolder: string } {
  const normalized = normalizeFolderPath(rawPath);

  if (!getLibraryPaths().includes(normalized)) {
    return { error: "Default download folder must be one of the configured library folders." };
  }

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, defaultDownloadFolder: normalized })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { defaultDownloadFolder: normalized } })
    .run();

  return { defaultDownloadFolder: normalized };
}

export function getBoxOneStreakRequired(): number {
  const row = db
    .select()
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.boxOneStreakRequired ?? 2;
}

export function setBoxOneStreakRequired(required: number): { error: string } | { boxOneStreakRequired: number } {
  if (!Number.isInteger(required) || required < 1) {
    return { error: "Box one streak requirement must be an integer of at least 1." };
  }

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, boxOneStreakRequired: required })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { boxOneStreakRequired: required } })
    .run();

  return { boxOneStreakRequired: required };
}

export const DEFAULT_DAY_START_HOUR = 4;

/** The local hour a new study day begins: due cards, daily new cards and stats all turn over then. */
export function getDayStartHour(): number {
  const row = db.select({ hour: mediaLibrarySettings.dayStartHour }).from(mediaLibrarySettings).where(eq(mediaLibrarySettings.id, SETTINGS_ID)).get();
  return row?.hour ?? DEFAULT_DAY_START_HOUR;
}

export function setDayStartHour(hour: unknown): { error: string } | { dayStartHour: number } {
  if (typeof hour !== "number" || !Number.isInteger(hour) || hour < 0 || hour > 23) {
    return { error: "The day must start at a whole hour from 0 to 23." };
  }
  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, dayStartHour: hour })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { dayStartHour: hour } })
    .run();
  return { dayStartHour: hour };
}

export function getStreamCacheMaxBytes(): number {
  const row = db
    .select()
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.streamCacheMaxBytes ?? 1_073_741_824;
}

export function setStreamCacheMaxBytes(maxBytes: number): { error: string } | { streamCacheMaxBytes: number } {
  if (!Number.isInteger(maxBytes) || maxBytes < 1) {
    return { error: "Cache size must be a positive integer number of bytes." };
  }

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, streamCacheMaxBytes: maxBytes })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { streamCacheMaxBytes: maxBytes } })
    .run();

  return { streamCacheMaxBytes: maxBytes };
}

export function getAutoDownload(): boolean {
  const row = db
    .select()
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.autoDownload ?? false;
}

export function setAutoDownload(enabled: boolean): { error: string } | { autoDownload: boolean } {
  if (typeof enabled !== "boolean") {
    return { error: "Auto download must be a boolean." };
  }

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, autoDownload: enabled })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { autoDownload: enabled } })
    .run();

  return { autoDownload: enabled };
}

export function getOfflineMode(): boolean {
  const row = db
    .select({ offlineMode: mediaLibrarySettings.offlineMode })
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.offlineMode ?? false;
}

export function setOfflineMode(enabled: unknown): { error: string } | { offlineMode: boolean } {
  if (typeof enabled !== "boolean") {
    return { error: "enabled is required and must be a boolean" };
  }

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, offlineMode: enabled })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { offlineMode: enabled } })
    .run();

  return { offlineMode: enabled };
}

export function getPartyAutoDownload(): boolean {
  const row = db
    .select()
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.partyAutoDownload ?? false;
}

export function setPartyAutoDownload(enabled: boolean): { error: string } | { partyAutoDownload: boolean } {
  if (typeof enabled !== "boolean") {
    return { error: "Party auto download must be a boolean." };
  }

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, partyAutoDownload: enabled })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { partyAutoDownload: enabled } })
    .run();

  return { partyAutoDownload: enabled };
}

export function getThemesOnly(): boolean {
  const row = db
    .select()
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.themesOnly ?? false;
}

export function setThemesOnly(enabled: boolean): { error: string } | { themesOnly: boolean } {
  if (typeof enabled !== "boolean") {
    return { error: "Themes only must be a boolean." };
  }

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, themesOnly: enabled })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { themesOnly: enabled } })
    .run();

  return { themesOnly: enabled };
}

export function getJapaneseBreakdown(): boolean {
  const row = db
    .select({ japaneseBreakdown: mediaLibrarySettings.japaneseBreakdown })
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.japaneseBreakdown ?? false;
}

export function setJapaneseBreakdown(enabled: unknown): { error: string } | { japaneseBreakdown: boolean } {
  if (typeof enabled !== "boolean") {
    return { error: "enabled is required and must be a boolean" };
  }

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, japaneseBreakdown: enabled })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { japaneseBreakdown: enabled } })
    .run();

  return { japaneseBreakdown: enabled };
}

export function getAfterAnswer(): AfterAnswer {
  const row = db
    .select({ afterAnswer: mediaLibrarySettings.afterAnswer })
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.afterAnswer ?? "details";
}

export function setAfterAnswer(value: unknown): { error: string } | { afterAnswer: AfterAnswer } {
  const afterAnswer = parseAfterAnswer(value);
  if (!afterAnswer) return { error: "Choose the full details, the answer card, or just the bar." };

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, afterAnswer })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { afterAnswer } })
    .run();

  return { afterAnswer };
}

export function getAnswerCardTheme(): AnswerCardTheme {
  const row = db
    .select({ answerCardTheme: mediaLibrarySettings.answerCardTheme })
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.answerCardTheme ?? "match";
}

export function setAnswerCardTheme(value: unknown): { error: string } | { answerCardTheme: AnswerCardTheme } {
  const answerCardTheme = parseAnswerCardTheme(value);
  if (!answerCardTheme) return { error: "Unknown answer card look." };

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, answerCardTheme })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { answerCardTheme } })
    .run();

  return { answerCardTheme };
}

export function getPlayableOfflineOnly(): boolean {
  const row = db
    .select({ playableOfflineOnly: mediaLibrarySettings.playableOfflineOnly })
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.playableOfflineOnly ?? false;
}

export function setPlayableOfflineOnly(enabled: unknown): { error: string } | { playableOfflineOnly: boolean } {
  if (typeof enabled !== "boolean") {
    return { error: "enabled is required and must be a boolean" };
  }

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, playableOfflineOnly: enabled })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { playableOfflineOnly: enabled } })
    .run();

  return { playableOfflineOnly: enabled };
}

export function getIncludeInsertSongs(): boolean {
  const row = db
    .select()
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.includeInsertSongs ?? false;
}

export function setIncludeInsertSongs(enabled: boolean): { error: string } | { includeInsertSongs: boolean } {
  if (typeof enabled !== "boolean") {
    return { error: "Include insert songs must be a boolean." };
  }

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, includeInsertSongs: enabled })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { includeInsertSongs: enabled } })
    .run();

  return { includeInsertSongs: enabled };
}

export function getClipSource(): ClipSource {
  const row = db
    .select()
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.clipSource ?? "anisongdb";
}

export function setClipSource(source: string): { error: string } | { clipSource: ClipSource } {
  if (!isClipSource(source)) {
    return { error: "Clip source must be 'anisongdb', 'both', 'animethemesFirst', or 'animethemes'." };
  }

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, clipSource: source })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { clipSource: source } })
    .run();

  return { clipSource: source };
}

export function getPlaybackMode(): "auto" | "audioOnly" {
  const row = db
    .select()
    .from(mediaLibrarySettings)
    .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
    .get();
  return row?.playbackMode ?? "auto";
}

export function setPlaybackMode(mode: string): { error: string } | { playbackMode: "auto" | "audioOnly" } {
  if (mode !== "auto" && mode !== "audioOnly") {
    return { error: "Playback mode must be 'auto' or 'audioOnly'." };
  }

  db.insert(mediaLibrarySettings)
    .values({ id: SETTINGS_ID, playbackMode: mode })
    .onConflictDoUpdate({ target: mediaLibrarySettings.id, set: { playbackMode: mode } })
    .run();

  return { playbackMode: mode };
}

// Packaged builds (and fresh dev/preview installs) otherwise start with no
// media library folder at all, so a first card can't be downloaded without a
// trip to /settings first. Seeds a "themes" folder alongside the SQLite DB
// (dataDir already resolves to the OS-appropriate user-data directory for a
// packaged build - see launcher/userDataDir.ts) and adds it as the sole
// library folder, which getDefaultDownloadFolder() then already picks up
// automatically as the default download destination. Only runs once: any
// existing library configuration is left untouched.
export function ensureDefaultLibraryFolder(dataDir: string): void {
  if (getLibraryPaths().length > 0) return;

  const themesDir = normalizeFolderPath(join(dataDir, "themes"));
  if (!existsSync(themesDir)) {
    mkdirSync(themesDir, { recursive: true });
  }
  saveLibraryPaths([themesDir]);
}

export function addLibraryPath(rawPath: string): { error: string } | { libraryPaths: string[] } {
  const normalized = normalizeFolderPath(rawPath);

  const validationError = validateFolderPath(normalized);
  if (validationError) {
    return { error: validationError };
  }

  const current = getLibraryPaths();
  if (current.includes(normalized)) {
    return { error: "This folder is already configured." };
  }

  const libraryPaths = [...current, normalized];
  saveLibraryPaths(libraryPaths);
  return { libraryPaths };
}

export function isPathWithinLibrary(candidatePath: string): boolean {
  return getLibraryPaths().some((libraryPath) => {
    const rel = relative(libraryPath, candidatePath);
    return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
  });
}

export function removeLibraryPath(rawPath: string): string[] {
  const normalized = normalizeFolderPath(rawPath);
  const current = getLibraryPaths();
  const libraryPaths = current.filter((path) => path !== normalized);

  if (libraryPaths.length !== current.length) {
    saveLibraryPaths(libraryPaths);
    if (getDefaultDownloadFolder() === normalized) {
      db.update(mediaLibrarySettings)
        .set({ defaultDownloadFolder: null })
        .where(eq(mediaLibrarySettings.id, SETTINGS_ID))
        .run();
    }
  }

  return libraryPaths;
}
