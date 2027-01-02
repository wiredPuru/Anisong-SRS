import { randomBytes } from "node:crypto";
import { inArray } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, artist, song } from "../db/schema.ts";
import { getCardsByIds } from "./cards.ts";
import { EMPTY_ANSWER_FACTS, parseAnimeVintage, partyAnswerFacts } from "./partyAnswerFacts.ts";
import { animeCoverUrl } from "./animeCoverSql.ts";
import { fetchAnimeDetailsByIds } from "../lib/anilist.ts";
import { AnisongUnknownLabelsError, toThemeSlot, type AnisongRandomSong, type AnisongSongResult } from "../lib/anisongdb.ts";
import { catalogSongFilters, withoutLabels } from "./partyCatalogFilters.ts";
import { noteCatalogShows, pickCatalogSongs, resetCatalogPicker, type TieredSong } from "./partyCatalogPicker.ts";
import { currentRanking, loadPopularityRanking } from "./popularityRanking.ts";
import { markItem, rankedLevels, withAutoEffects, type LevelOf } from "./partyAutoEffects.ts";
import { getClipSource, getDefaultDownloadFolder, getIncludeInsertSongs, getPartyAutoDownload, getPlaybackMode } from "./mediaLibrary.ts";
import { downloadCatalogClip, selectDownloadTargets, withLocalClip } from "./partyDownload.ts";
import { cachedFilePathIfPresent, isStreamCached, removeCachedStream, resolveCachedPath } from "./streamCache.ts";
import { scanClipForTitles } from "../lib/censorScanner.ts";
import { writeChoiceDecoys } from "../lib/choiceWriter.ts";
import { createCensorRunner } from "./partyCensorRunner.ts";
import { clipKeyOf, forgetSavedCensor, loadSavedCensor, storeSavedCensor } from "./partyCensorStore.ts";
import { findQuickTunnel, launchQuickTunnel, stopQuickTunnel } from "../lib/quickTunnel.ts";
import { loadPartyDomain } from "./partyDomain.ts";
import { createPartyTunnel } from "./partyTunnel.ts";
import { findAlternateClip } from "./partySourceSwap.ts";
import { clipProvider, isClipUrlAllowed } from "./clipSource.ts";
import { isInsertSlot } from "./themeSlot.ts";
import {
  isNameCategory,
  nameChoices,
  numberChoices,
  pickChoices,
  rightNames,
  shuffleNames,
  type ChoiceCandidate,
  type ChoiceDecoys,
  type NameCategory,
} from "./partyChoices.ts";
import { ENDLESS_TIERS, type EndlessTier } from "./difficultyMix.ts";
import { createPopularSongsLoader } from "./popularSongsLoader.ts";
import type { PopularSongs } from "./songPopularity.ts";
import { nextDisplayLead, type DisplayLead, type DisplayReporter } from "./partyDisplayLead.ts";
import { ENDLESS_AHEAD, ENDLESS_BATCH, ENDLESS_CATALOG_BATCH, libraryTier, pickEndlessSongs } from "./partyEndless.ts";
import { artistKey, SERIES_WAIT, type HeardSong } from "./endlessSpacing.ts";
import { loadLibrarySeries, loadSeries, seriesOfShow } from "./animeSeries.ts";
import { loadEndlessPlays, storeEndlessPlay, type EndlessPlay } from "./partyEndlessHistory.ts";
import { listEndlessCandidates } from "./partySources.ts";
import { loadSavedRules, storeSavedRules } from "./partyRulesStore.ts";
import type { EndlessPresetSettings } from "./partyEndlessPresets.ts";
import { hasShowFilters } from "./partyShowPool.ts";
import { loadCensorSettings, loadKeptEffects, loadPartyOptions, loadSavedDisplayTheme, loadSavedPoints, loadScoresOnReveal, storeCensorSettings, storeKeptEffects, storePartyOptions, storeSavedDisplayTheme, storeSavedPoints, storeScoresOnReveal } from "./partySettingsStore.ts";
import type { PartySessionSong } from "./partySessionLog.ts";
import { partyAllTime } from "./partyStats.ts";
import { playedSongs, sessionExists, storeSession, toSavedSession, type SavedSessionData } from "./partySavedSessions.ts";
import { getPartyVideo, partyVideoCardId, partyVideoPath, type PartyVideo } from "./partyVideos.ts";
import { setSongCatalogId, type SetListEntry } from "./partySetLists.ts";
import { parentShowNames, type TypedAnswer } from "./partyTyping.ts";
import { buildThemeHistory, type SeriesShow } from "./partyThemeHistory.ts";
import type { HistorySong } from "./partyHistoryAdd.ts";
import { themeNote } from "./partyThemeNote.ts";
import { loadSeriesShows, savedSeries, type SeriesLookup } from "./partyThemeHistoryLoad.ts";
import { popularityCutoffs } from "./popularityCutoffs.ts";
import { scanLevelOf } from "./partyScanLevel.ts";
import { getOfflineMode } from "./mediaLibrary.ts";
import { assertOnline } from "./networkMode.ts";
import { localMediaAvailable } from "./localMedia.ts";
import { parseStudyFilters, THEME_TYPES, type StudyFilters, type ThemeType } from "./studyFilters.ts";
import { effectiveThemeTypes, typeOfSlot } from "./themeMix.ts";
import { EMPTY_DETAILS, type PartyAnimeDetails } from "./partyLightning.ts";
import { createPlayerRegistry } from "./partyPlayers.ts";
import {
  applyPartyCommand,
  currentPartyItem,
  initialPartyState,
  lightningStep,
  PARTY_LOAD_MAX,
  PARTY_READY_AHEAD,
  listPartyClips,
  nextPartyClip,
  phoneSongDetail,
  playedPartyItem,
  pickPartyClip,
  shouldRevealEarly,
  withClipStatus,
  typingSeriesIds,
  withSeriesStatus,
  withThemeHistory,
  timerMayReveal,
  videoMarksUp,
  toHostState,
  toQueueItem,
  upcomingCardIds,
  type PartyAddPosition,
  type PartyCatalogNote,
  type PartyEndless,
  type PartyCommand,
  type PartyAllTime,
  type PartyGameState,
  type PartyInternalCommand,
  type PartyJoinInfo,
  type PartyLootStatus,
  type PartyPosition,
  type PartyQueueItem,
  SKIP_REVEAL_SECONDS,
  settleSkipVote,
} from "./partyGame.ts";

// One game per party process, in memory: a restart ends it.
let state: PartyGameState = initialPartyState();
const listeners = new Set<(state: PartyGameState) => void>();

// The saved rules and display theme join the state on first use, once the database is ready.
let rulesLoaded = false;
function ensureRulesLoaded(): void {
  if (rulesLoaded) return;
  rulesLoaded = true;
  const saved = loadSavedRules();
  if (saved.text) state = applyPartyCommand(state, { type: "rules", ...saved });
  const theme = loadSavedDisplayTheme();
  if (theme) state = applyPartyCommand(state, { type: "displayTheme", theme });
  const censorSettings = loadCensorSettings();
  if (censorSettings) state = applyPartyCommand(state, { type: "censorSettings", settings: censorSettings });
  const points = loadSavedPoints();
  if (points) state = applyPartyCommand(state, { type: "points", points });
  const options = loadPartyOptions();
  if (options) state = applyPartyCommand(state, { type: "options", options });
  const kept = loadKeptEffects();
  if (kept) state = applyPartyCommand(state, { type: "effectsKeep", effects: kept });
  if (loadScoresOnReveal()) state = applyPartyCommand(state, { type: "scoresOnReveal", enabled: true });
}

export function getPartyState(): PartyGameState {
  ensureRulesLoaded();
  return state;
}

export function onPartyChange(listener: (state: PartyGameState) => void): () => void {
  listeners.add(listener);
  if (process.env.GAQ_PARTY === "1") tunnel.watch();
  return () => listeners.delete(listener);
}

const playerPort = Number(process.env.GAQ_PARTY_PLAYER_PORT || 4003);
const domain = loadPartyDomain();
const tunnel = createPartyTunnel({
  find: () => findQuickTunnel(playerPort, domain),
  launch: (temporary) => launchQuickTunnel(playerPort, temporary ? null : domain),
  stopOutside: stopQuickTunnel,
  watching: () => listeners.size > 0,
  onChange: () => listeners.forEach((listener) => listener(state)),
});
// Players must not be able to join, or the link stay open, once the party is over.
if (process.env.GAQ_PARTY === "1") process.on("exit", () => tunnel.kill());

export function startPartyTunnel(temporary = false): Promise<void> {
  assertOnline();
  return tunnel.start(temporary);
}

export function stopPartyTunnel(): Promise<void> {
  return tunnel.stop();
}

/** What the host panel shows: the game, plus the online join address while a tunnel is running. */
export function partyHostView(current: PartyGameState) {
  return { ...toHostState(current), onlineUrl: tunnel.url(), tunnel: { ...tunnel.status(), domain: domain?.hostname ?? null } };
}

// A remote clip plays only once the stream cache holds all of it, so the
// current song and the ones the display buffers ahead are fetched as soon as
// the game moves. Failures are the clip route's to report.
// Songs are queued with whichever clip they have, so a game never loses songs
// to the Clip source setting. As each one nears playback it is switched to the
// setting's provider; one with no match there keeps its clip (see swapQueueSource).
const QUEUE_CLIP_SOURCE = "both" as const;
const autoSwitchTried = new Set<string>();

function needsProviderSwitch(item: PartyQueueItem): boolean {
  const { source } = item.clip;
  return source.type === "remote" && !item.clipOverride && !isClipUrlAllowed(source.url, getClipSource());
}

// AnimeThemes preferred: both sites may play, so the song plays either way and
// only swaps while it is still waiting.
function prefersOtherSite(item: PartyQueueItem): boolean {
  const { source } = item.clip;
  return getClipSource() === "animethemesFirst" && source.type === "remote" && !item.clipOverride
    && item.aniListId !== undefined && !isInsertSlot(item.answer.themeSlot) && clipProvider(source.url) === "anisongdb";
}

function prefetchAround(current: PartyGameState): void {
  if (getOfflineMode()) return;
  const from = Math.max(current.index, 0);
  current.queue.slice(from, current.index + 1 + PARTY_READY_AHEAD).forEach((item, offset) => {
    if (getOfflineMode()) return;
    const onlyPreferred = from + offset > current.index && prefersOtherSite(item);
    if (!needsProviderSwitch(item) && !onlyPreferred) {
      fetchClip(item);
    } else if (!autoSwitchTried.has(item.token)) {
      autoSwitchTried.add(item.token);
      void swapQueueSource(from + offset, { keepOnMiss: true, optional: onlyPreferred });
    }
  });
}

/** The host changed Clip source: songs near playback switch to the new provider. */
export function partyClipSourceChanged(): void {
  autoSwitchTried.clear();
  prefetchAround(state);
}

// Fetches a remote clip into the stream cache, showing the host whether it is
// ready, on its way, or failed. A local or already cached clip is ready at once.
function fetchClip(item: PartyQueueItem): void {
  const { source } = item.clip;
  if (source.type !== "remote" || isStreamCached(source.url)) {
    if (state.clipStatus[item.token] !== "failed") commit(withClipStatus(state, item.token, "ready"));
    return;
  }
  commit(withClipStatus(state, item.token, "fetching"));
  void resolveCachedPath(source.url)
    .then((result) => commit(withClipStatus(state, item.token, "error" in result ? "failed" : "ready")))
    .catch(() => commit(withClipStatus(state, item.token, "failed")));
}

/** Gives a song a fresh try: a new token, so the display reloads it, and a new copy when the last one failed. */
function retryQueueItem(index: number): void {
  const item = state.queue[index];
  if (!item) return;
  const { source } = item.clip;
  if (source.type === "remote" && state.clipStatus[item.token] === "failed" && !getOfflineMode()) removeCachedStream(source.url);
  const replacement = { ...item, token: randomBytes(12).toString("hex") };
  commit(applyPartyCommand(state, { type: "queueClip", index }, { loaded: [replacement] }));
  if (!getOfflineMode()) fetchClip(replacement);
}

/**
 * Looks the song up at the other provider (AnisongDB or AnimeThemes) and plays
 * that clip instead. The host asked for it, so it plays even where the Clip
 * source setting would exclude that provider. Party only: no card changes.
 */
async function swapQueueSource(index: number, options: { keepOnMiss?: boolean; optional?: boolean } = {}): Promise<void> {
  const item = state.queue[index];
  if (!item || getOfflineMode()) return;
  const { aniListId } = item;
  if (aniListId === undefined) return;
  const { token } = item;
  commit(withClipStatus(state, token, "fetching"));
  let clip: PartyQueueItem["clip"] | null = null;
  try {
    clip = await findAlternateClip({ aniListId, songTitle: item.answer.songTitle, current: item.clip, audioOnly: getPlaybackMode() === "audioOnly" });
  } catch {
    clip = null;
  }
  // The queue may have moved while this was out; the song is found by its token.
  const at = state.queue.findIndex((queued) => queued.token === token);
  if (at < 0) return;
  // Already on screen: a clip that may play is not worth restarting the song for.
  if (options.optional && at <= state.index) return fetchClip(state.queue[at]!);
  if (!clip || clip.source.type !== "remote") {
    // An automatic switch that finds nothing lets the song keep its own clip
    // rather than leave a hole in the game; the warning says why.
    if (options.keepOnMiss) commit(applyPartyCommand(state, { type: "queueClip", index: at }, { loaded: [{ ...state.queue[at]!, clipOverride: true }] }));
    if (options.optional) fetchClip(state.queue[at]!);
    else commit(withClipStatus(state, token, "noSource"));
    return;
  }
  const { clipOverride: _previous, ...current } = state.queue[at]!;
  // Without the mark, a clip the host chose would be swapped straight back.
  const override = needsProviderSwitch({ ...current, clip }) || prefersOtherSite({ ...current, clip });
  const replacement: PartyQueueItem = { ...current, clip, token: randomBytes(12).toString("hex"), ...(override ? { clipOverride: true } : {}) };
  commit(applyPartyCommand(state, { type: "queueClip", index: at }, { loaded: [replacement] }));
  fetchClip(replacement);
}

/** The clip's file on this computer: a library or downloaded file, or the finished stream cache copy. */
export function partyClipFile(item: PartyQueueItem): string | null {
  const { source } = item.clip;
  if (item.video) return existsSync(partyVideoPath(item.video.id)) ? partyVideoPath(item.video.id) : null;
  if (source.type === "remote") return cachedFilePathIfPresent(source.url);
  return localFileUsable(source.path) ? source.path : null;
}

const censorRunner = createCensorRunner({
  getState: () => state,
  commit,
  clipFile: partyClipFile,
  clipKey: clipKeyOf,
  load: loadSavedCensor,
  save: storeSavedCensor,
  scan: scanClipForTitles,
  canScan: () => !getOfflineMode(),
  level: scanLevelOf,
});

/** Drops a saved scan; a queued copy of the song counts as not scanned again. */
export function forgetPartyCensor(key: string): void {
  forgetSavedCensor(key);
  censorRunner.forget(key);
}

const downloadAttempted = new Set<string>();
let downloading = false;

// Catalog songs have no card, so Study's Auto Download never reaches them.
// Runs one at a time, and a finished file only replaces a song that has not started.
async function downloadUpcoming(): Promise<void> {
  if (downloading || getOfflineMode() || !getPartyAutoDownload()) return;
  const folder = getDefaultDownloadFolder();
  if (!folder) return;
  downloading = true;
  try {
    for (let next = selectDownloadTargets(state, downloadAttempted)[0]; next; next = selectDownloadTargets(state, downloadAttempted)[0]) {
      if (getOfflineMode()) return;
      downloadAttempted.add(next.token);
      const clip = await downloadCatalogClip(next, folder);
      if (clip) commit(withLocalClip(state, next.token, clip));
    }
  } finally {
    downloading = false;
  }
}

let timerHandle: ReturnType<typeof setTimeout> | null = null;

// An auto-reveal timer fires on the server, so it lands even if the host's
// phone sleeps. Any new timer, a stop, or a move replaces the timer object,
// which is what the check below compares against.
function scheduleTimer(): void {
  if (timerHandle) clearTimeout(timerHandle);
  timerHandle = null;
  const timer = state.timer;
  if (!timer?.autoReveal) return;
  timerHandle = setTimeout(() => {
    timerHandle = null;
    // A player answering holds the reveal; judging them Wrong lands it.
    if (state.timer === timer && state.phase === "guessing" && timerMayReveal(state)) {
      commit(applyPartyCommand(state, { type: "reveal" }));
    }
  }, Math.max(0, timer.endsAt - Date.now()));
}

/** How long a video's marks stay up after the last one, so a click can be seen and taken back. */
const VIDEO_MARKS_MS = 5000;
let videoMarksHandle: ReturnType<typeof setTimeout> | null = null;

// A video runs through many questions with nothing between them, so its marks
// clear on their own and the same ones can be given again.
function scheduleVideoMarks(): void {
  if (videoMarksHandle) clearTimeout(videoMarksHandle);
  videoMarksHandle = null;
  if (!videoMarksUp(state)) return;
  videoMarksHandle = setTimeout(() => {
    videoMarksHandle = null;
    commit(applyPartyCommand(state, { type: "newRound" }));
  }, VIDEO_MARKS_MS);
}

let cooldownHandle: ReturnType<typeof setTimeout> | null = null;

// Tells the phones when someone's wait is over.
function scheduleCooldown(): void {
  if (cooldownHandle) clearTimeout(cooldownHandle);
  cooldownHandle = null;
  const ends = Object.values(state.buzzCooldowns);
  if (!ends.length) return;
  cooldownHandle = setTimeout(() => {
    cooldownHandle = null;
    commit(applyPartyCommand(state, { type: "cooldownOver", now: Date.now() }));
    // A timer can fire a moment early, which ends nothing.
    if (!cooldownHandle) scheduleCooldown();
  }, Math.max(1, Math.min(...ends) - Date.now()));
}

// A little past the last seconds, for a display that never reports the end.
const SKIP_FALLBACK_MS = 9000;
// How long the answer stays when a song voted off early is not playing to an end.
const SKIP_HOLD_MS = SKIP_REVEAL_SECONDS * 1000;
let skipHandle: ReturnType<typeof setTimeout> | null = null;

function scheduleSkip(): void {
  if (skipHandle) clearTimeout(skipHandle);
  skipHandle = null;
  if (!state.skipping) return;
  const token = currentPartyItem(state)?.token;
  const held = !state.playing || state.lightning !== null;
  skipHandle = setTimeout(() => {
    skipHandle = null;
    if (state.skipping && (state.playing || held) && currentPartyItem(state)?.token === token) commit(applyPartyCommand(state, { type: "next" }));
  }, held ? SKIP_HOLD_MS : SKIP_FALLBACK_MS);
}

let levelOf: LevelOf | null = null;
// False while the levels come from the library, so the ranking is tried again.
let levelsRanked = false;
let loadingLevels = false;

// AniList's ranking, or how popular the library says a show is when the ranking cannot be loaded.
async function loadLevels(): Promise<void> {
  if (loadingLevels) return;
  loadingLevels = true;
  try {
    const ranking = await loadPopularityRanking();
    levelsRanked = ranking !== null;
    levelOf = ranking ? rankedLevels(ranking) : savedLevels();
    commit(withAutoEffects(state, levelOf));
  } finally {
    loadingLevels = false;
  }
}

function savedLevels(): LevelOf {
  const rows = db.select({ aniListId: anime.aniListId, popularity: anime.popularity }).from(anime).all();
  const popularity = new Map(rows.map((row) => [row.aniListId, row.popularity]));
  return ({ aniListId }) => libraryTier(aniListId === undefined ? null : (popularity.get(aniListId) ?? null), popularityCutoffs());
}

/** Marks a freshly found song, so even the first of a game starts with its effect. */
function withAutoMark(item: PartyQueueItem): PartyQueueItem {
  return levelOf ? markItem(item, state.options.autoEffects, levelOf) : item;
}

function syncAutoEffects(): void {
  if (levelOf) commit(withAutoEffects(state, levelOf));
  if (!levelsRanked && state.options.autoEffects.enabled) void loadLevels();
}

let toppingUp = false;
let fetchingCatalog = false;
let staleCatalogBatch = false;
// Bumped by every endless command, so a fetch that outlived its filters is dropped.
let catalogGeneration = 0;

// A song straight from AnisongDB has no card behind it, so its id is the
// negated AMQ song id: unique, and never colliding with a library card.
export interface CatalogSong {
  annSongId: number;
  themeSlot: string;
  songTitle: string;
  artistName: string;
  animeEnglish: string;
  animeRomaji: string;
  videoUrl: string | null;
  audioUrl: string | null;
  aniListId: number | null;
  /** AMQ's season label, e.g. "Fall 2013", when the source gives one. */
  animeVintage?: string | null;
}

function catalogItem(song: CatalogSong): PartyQueueItem | null {
  const clip = pickPartyClip(
    { localVideoPath: null, localAudioPath: null, animethemesVideoUrl: song.videoUrl, animethemesAudioUrl: song.audioUrl },
    { clipSource: QUEUE_CLIP_SOURCE, playbackMode: getPlaybackMode() },
  );
  if (!clip) return null;
  return withAutoMark({
    token: randomBytes(12).toString("hex"),
    cardId: -song.annSongId,
    clip,
    details: EMPTY_DETAILS,
    ...(song.aniListId !== null ? { aniListId: song.aniListId } : {}),
    answer: {
      animeTitleEnglish: song.animeEnglish,
      animeTitleRomaji: song.animeRomaji,
      animeTitleNative: song.animeRomaji,
      songTitle: song.songTitle,
      artistName: song.artistName,
      themeSlot: song.themeSlot,
      coverImageUrl: null,
      // Season and year now; format, studios and the rest arrive with fillCatalogFacts.
      facts: { ...EMPTY_ANSWER_FACTS, ...parseAnimeVintage(song.animeVintage) },
    },
  });
}

function fromRandom(song: AnisongRandomSong): PartyQueueItem | null {
  const themeSlot = toThemeSlot(song.songType) ?? (getIncludeInsertSongs() ? `IN-${song.annSongId}` : null);
  return themeSlot ? catalogItem({ ...song, themeSlot }) : null;
}

// The last catalog search, so adding a result needs no second AnisongDB call.
let lastCatalogSearch = new Map<number, CatalogSong>();

export function rememberCatalogSearch(results: AnisongSongResult[]): void {
  lastCatalogSearch = new Map(
    results.map((song) => [
      song.annSongId,
      { ...song, artistName: song.artistName ?? "Unknown artist", animeEnglish: song.animeTitleRomaji, animeRomaji: song.animeTitleRomaji, aniListId: song.animeAniListId },
    ]),
  );
}

/** Adds songs from the last catalog search to the queue; the count actually added. */
export function addCatalogSongs(annSongIds: number[], position: PartyAddPosition = "end"): { loaded: number; moved: number } {
  assertOnline();
  const songs = annSongIds.map((id) => lastCatalogSearch.get(id)).filter((song) => song !== undefined);
  return placeCatalogItems(annSongIds, songs.map(catalogItem), position);
}

/** Queues a row of the opening and ending history. */
export function addHistorySong(found: HistorySong, position: PartyAddPosition): { loaded?: number; moved?: number } {
  if ("cardId" in found) {
    return runPartyCommand({ type: "load", cardIds: [found.cardId], shuffle: false, downloadedOnly: false, append: true, position });
  }
  const item = catalogItem(found.catalog);
  // A version the host picked must not be switched to another provider's clip.
  return placeCatalogItems([found.catalog.annSongId], [item && found.fixedClip ? { ...item, clipOverride: true } : item], position);
}

const placeCatalogItems = (annSongIds: number[], found: (PartyQueueItem | null)[], position: PartyAddPosition) =>
  placeItems(annSongIds.map((id) => -id), found, position);

function placeItems(cardIds: number[], found: (PartyQueueItem | null)[], position: PartyAddPosition): { loaded: number; moved: number } {
  const upcoming = upcomingCardIds(state);
  const currentId = state.queue[state.index]?.cardId;
  const items = found
    .filter((item): item is PartyQueueItem => item !== null && item.cardId !== currentId && !upcoming.has(item.cardId))
    .map((item) => (state.index >= 0 ? { ...item, manual: true } : item))
    .slice(0, Math.max(0, PARTY_LOAD_MAX - state.queue.length));
  // A song can only be waiting if it was found before, so its id is known.
  const moved = cardIds.filter((id) => upcoming.has(id)).length;
  if (!items.length && !moved) return { loaded: 0, moved: 0 };
  commit(
    applyPartyCommand(
      state,
      { type: "load", cardIds, shuffle: false, downloadedOnly: false, append: true, position },
      { loaded: items },
    ),
  );
  return { loaded: items.length, moved };
}

/** Plays a set list in its own order as a new game, or puts it in the queue; songs with no clip are left out. */
export function queueSetList(songs: SetListEntry[], when: QueueWhen): QueueResult {
  ensureRulesLoaded();
  const cards = libraryItems(songs.flatMap((song) => song.cardId ?? []));
  return queueInOrder(songs.map((song) => (song.cardId !== null ? (cards.get(song.cardId) ?? null) : catalogItem({ ...song.song, annSongId: setSongCatalogId(song) }))), when);
}

// Above the ids set lists use and below the videos', for a song whose card is gone.
const LOST_CARD_ID_BASE = 6_000_000_000;

/** Plays a saved game's songs again, in the order they were played. */
export function queueSavedSession(data: SavedSessionData, when: QueueWhen): QueueResult {
  ensureRulesLoaded();
  const songs = playedSongs(data);
  const cards = libraryItems(songs.flatMap((song) => (song.cardId > 0 ? song.cardId : [])));
  return queueInOrder(songs.map((song) => cards.get(song.cardId) ?? replayItem(song)), when);
}

function replayItem({ cardId, answer, replay: { aniListId, kind, url, videoId } }: PartySessionSong): PartyQueueItem | null {
  if (videoId !== null) {
    const video = getPartyVideo(videoId);
    return video && videoItem(video);
  }
  return catalogItem({
    annSongId: cardId > 0 ? LOST_CARD_ID_BASE + cardId : -cardId,
    themeSlot: answer.themeSlot,
    songTitle: answer.songTitle,
    artistName: answer.artistName,
    animeEnglish: answer.animeTitleEnglish,
    animeRomaji: answer.animeTitleRomaji,
    videoUrl: kind === "video" ? url : null,
    audioUrl: kind === "audio" ? url : null,
    aniListId,
  });
}

type QueueWhen = "now" | PartyAddPosition;
type QueueResult = { loaded: number; moved: number; skipped: number };

const libraryItems = (cardIds: number[]) => new Map(resolveQueue(cardIds, false).items.map((item) => [item.cardId, item]));

/** Queues songs in this order; null stands for one with no clip to play. */
function queueInOrder(found: (PartyQueueItem | null)[], when: QueueWhen): QueueResult {
  const items = found.filter((item): item is PartyQueueItem => item !== null);
  const skipped = found.length - items.length;
  if (!items.length) return { loaded: 0, moved: 0, skipped };
  const cardIds = items.map((item) => item.cardId);
  if (when !== "now") return { ...placeItems(cardIds, items, when), skipped };
  // An endless queue would keep adding songs after the list's last one.
  if (state.endless) runPartyCommand({ type: "endless", config: null });
  commit(applyPartyCommand(state, { type: "load", cardIds }, { loaded: items }));
  commit(applyPartyCommand(state, { type: "play" }));
  return { loaded: items.length, moved: 0, skipped };
}

/** Closes the looting box and plays what was collected, in random order, instead of anything still waiting. An endless playlist carries on behind it. */
export function playLootedSongs(items: PartyQueueItem[]): void {
  ensureRulesLoaded();
  commit(applyPartyCommand(state, { type: "lootQuiz" }, { loaded: items }));
}

// Genres and tags AnisongDB refused for the current endless filters.
let unknownCatalogLabels = new Set<string>();

const EMPTY_CATALOG_NOTE: PartyCatalogNote = { notApplied: [], unknownLabels: [], noMatch: false, rankingUnavailable: false, matching: null, usedUp: false };

function setCatalogNote(change: Partial<PartyCatalogNote>): void {
  if (!state.endless?.outsideLibrary) return;
  const note: PartyCatalogNote = { ...EMPTY_CATALOG_NOTE, ...state.endless.catalogNote, ...change };
  if (JSON.stringify(note) === JSON.stringify(state.endless.catalogNote)) return;
  commit({ ...state, endless: { ...state.endless, catalogNote: note } });
}

// One fetch per kind AnisongDB can refuse (genres, then tags), plus two more
// tries when a season subset leaves nothing from a batch.
const CATALOG_ATTEMPTS = 4;

/** AMQ song ids already in the queue; catalog items carry the negated id. */
function queuedAnnSongIds(): Set<number> {
  return new Set(state.queue.filter((item) => item.cardId < 0).map((item) => -item.cardId));
}

// Played while endless was on, this party's songs after those of earlier ones.
type HeardPlay = EndlessPlay & Pick<HeardSong, "tier" | "themeType">;
let endlessPlays: HeardPlay[] | null = null;
const countedPlays = new Set<string>();

function playsBefore(): HeardPlay[] {
  endlessPlays ??= loadEndlessPlays().map((play) => ({ ...play, tier: null, themeType: null }));
  return endlessPlays;
}

const playOf = ({ aniListId, answer, endlessTier }: PartyQueueItem): HeardPlay => ({
  aniListId: aniListId ?? null,
  title: answer.animeTitleRomaji,
  artist: answer.artistName,
  tier: endlessTier ?? null,
  themeType: typeOfSlot(answer.themeSlot),
});

const heardOf = ({ aniListId, title, artist, tier, themeType }: HeardPlay): HeardSong => ({
  series: aniListId === null ? title : seriesOfShow(aniListId, title),
  artist: artistKey(artist),
  tier,
  themeType,
});

function countEndlessPlay(): void {
  const item = currentPartyItem(state);
  if (!state.endless || !state.playing || !item || item.video || countedPlays.has(item.token)) return;
  countedPlays.add(item.token);
  const play = playOf(item);
  playsBefore().push(play);
  storeEndlessPlay(play);
}

/** Every song an endless pick keeps its distance from, oldest first. Swapping one song puts those after it first, so the last entry is always the song before it. */
function heardSongs(swapping?: number): HeardSong[] {
  const queued = (items: PartyQueueItem[]) => items.filter((item) => !item.video && !countedPlays.has(item.token)).map(playOf);
  const before = [...playsBefore(), ...queued(state.queue.slice(0, swapping))];
  const after = swapping === undefined ? [] : queued(state.queue.slice(swapping + 1));
  return [...after, ...before].map(heardOf);
}

/** What online songs are drawn by: the endless settings, or a looting box's own. */
export interface CatalogSource {
  difficulties: PartyEndless["difficulties"];
  filters: StudyFilters | null;
  popular: PopularSongs | null;
  /** AMQ song ids not to give again. */
  queued: () => ReadonlySet<number>;
  /** Genres and tags AnisongDB turned out not to know. */
  unknownLabels: Set<string>;
  /** What to keep a distance from; a looting box or team event keeps none. */
  spacing?: { heard: HeardSong[]; hardNext: boolean };
}

const endlessSource = (swapping?: number, taken: PartyQueueItem[] = []): CatalogSource => ({
  difficulties: state.endless?.difficulties ?? null,
  filters: endlessFilters,
  popular: endlessPopular() ?? null,
  queued: () => new Set([...queuedAnnSongIds(), ...taken.map((item) => -item.cardId)]),
  unknownLabels: unknownCatalogLabels,
  spacing: {
    heard: [...heardSongs(swapping), ...taken.map((item) => heardOf(playOf(item)))],
    hardNext: swapping !== undefined && state.queue[swapping + 1]?.endlessTier === "hard",
  },
});

interface CatalogBatch {
  result: PartyQueueItem[] | "noMatch";
  /** What the host panel says about this batch. */
  note: Partial<PartyCatalogNote>;
  triedTiers: EndlessTier[];
  dryTiers: EndlessTier[];
}

// A tier this pick did not roll keeps what the last one found.
function setDryTiers(tried: EndlessTier[], dry: EndlessTier[]): void {
  if (!state.endless) return;
  const known = state.endless.dryTiers ?? [];
  const dryTiers = ENDLESS_TIERS.filter((tier) => (tried.includes(tier) ? dry : known).includes(tier));
  if (dryTiers.join() !== known.join()) commit({ ...state, endless: { ...state.endless, dryTiers } });
}

export const popularSongsLoader = createPopularSongsLoader();

function setPopularityNote(note: PartyEndless["popularityNote"]): void {
  if (!state.endless || (state.endless.popularityNote ?? null) === note) return;
  commit({ ...state, endless: { ...state.endless, popularityNote: note } });
}

/** The songs the popularity choice allows: null allows any, undefined has yet to be looked up. */
function endlessPopular(): PopularSongs | null | undefined {
  const level = state.endless?.popularity ?? "any";
  return level === "any" ? null : popularSongsLoader.current(level);
}

/** Songs wait for the lookup; when it fails, any song beats a stopped playlist. */
async function lookUpPopular(): Promise<void> {
  const level = state.endless?.popularity ?? "any";
  if (level === "any") return;
  setPopularityNote("loading");
  const songs = await popularSongsLoader.load(level);
  if (state.endless?.popularity !== level) return;
  setPopularityNote(songs ? null : "unavailable");
  topUpEndless();
}

/** The library's songs for the endless settings, or the whole library without them. */
function endlessCandidates(config: PartyEndless | null) {
  const popular = config ? endlessPopular() : null;
  const candidates = listEndlessCandidates(config?.scope, config ? endlessFilters : null);
  return (popular ? candidates.filter(({ song: ref }) => ref && popular.has(ref)) : candidates).map((candidate) => ({
    ...candidate,
    ...(candidate.song?.aniListId != null ? { series: seriesOfShow(candidate.song.aniListId, candidate.title) } : {}),
  }));
}

/** Rounds of songs without a clip before settling for what there is. */
const CLIP_TRIES = 20;

/** Library songs for the endless settings, ready for the queue. Only ones with a clip count, so a gap cannot undo the spacing. */
function pickLibraryItems(config: PartyEndless | null, count: number, swapping?: number): { items: PartyQueueItem[]; dryTiers: EndlessTier[] } {
  const downloadedOnly = config?.downloadedOnly ?? false;
  const candidates = endlessCandidates(config);
  void loadLibrarySeries(candidates.flatMap(({ song: ref }) => ref?.aniListId ?? []));
  const popularity = new Map(candidates.map((candidate) => [candidate.cardId, candidate.popularity]));
  const cutoffs = popularityCutoffs();
  const queue = state.queue.map((item) => item.cardId);
  for (let attempt = 1; ; attempt++) {
    const { cardIds, dryTiers } = pickEndlessSongs({
      candidates,
      cutoffs,
      difficulties: config?.difficulties ?? null,
      downloadedOnly,
      queue,
      heard: heardSongs(swapping),
      hardNext: swapping !== undefined && state.queue[swapping + 1]?.endlessTier === "hard",
      count,
      mix: config ? (endlessFilters?.themeMix ?? null) : null,
    });
    const { items, skipped } = resolveQueue(cardIds, downloadedOnly);
    if (!skipped || attempt === CLIP_TRIES) return { items: items.map((item) => ({ ...item, endlessTier: libraryTier(popularity.get(item.cardId) ?? null, cutoffs) })), dryTiers };
    const playable = new Set(items.map((item) => item.cardId));
    queue.push(...cardIds.filter((id) => !playable.has(id)));
  }
}

export async function fetchCatalogBatch(count: number, source: CatalogSource = endlessSource()): Promise<CatalogBatch> {
  const { difficulties, filters, popular, unknownLabels, spacing } = source;
  const { options, seasons, notAppliedWithoutAniList } = catalogSongFilters(filters, getIncludeInsertSongs());
  let note: Partial<PartyCatalogNote> = {};
  let tiers: Pick<CatalogBatch, "triedTiers" | "dryTiers"> = { triedTiers: [], dryTiers: [] };
  for (let attempt = 0; attempt < CATALOG_ATTEMPTS; attempt++) {
    const queued = source.queued();
    let pick;
    try {
      pick = await pickCatalogSongs({ difficulties, filters, popular, options: withoutLabels(options, unknownLabels), seasons, queued, count, ...(spacing && { ...spacing, seriesOf: seriesOfShow }) });
    } catch (error) {
      if (!(error instanceof AnisongUnknownLabelsError)) throw error;
      for (const label of error.labels) unknownLabels.add(label);
      continue;
    }
    note = {
      notApplied: pick.usedShowPool ? [] : notAppliedWithoutAniList,
      rankingUnavailable: !pick.usedRanking && difficulties !== null,
      matching: pick.matching,
      usedUp: pick.usedUp,
    };
    tiers = { triedTiers: pick.triedTiers, dryTiers: pick.dryTiers };
    if (pick.noMatch) return { result: "noMatch", note, ...tiers };
    const items = pick.songs.map(withTier).filter((item): item is PartyQueueItem => item !== null && !queued.has(-item.cardId));
    if (items.length) {
      if (!spacing) noteCatalogShows(pick.songs);
      return { result: items, note, ...tiers };
    }
    // A pool already looked further by itself; asking again would only spend AniList's rate limit.
    if (pick.usedShowPool) break;
  }
  return { result: [], note, ...tiers };
}

function withTier(song: TieredSong): PartyQueueItem | null {
  const item = fromRandom(song);
  return item && song.tier ? { ...item, endlessTier: song.tier } : item;
}

const SPACING_TRIES = 3;

/**
 * Online songs for the endless queue. Which series a show belongs to is only
 * looked up once it is picked, so a pick that turns out to be another season
 * of something waiting is given back, along with those after it, and the rest
 * are picked again. After a few tries a repeat beats no song.
 */
async function fetchSpacedBatch(count: number, swapping?: number): Promise<CatalogBatch> {
  const taken: PartyQueueItem[] = [];
  let batch: CatalogBatch | null = null;
  let repeat: PartyQueueItem | null = null;
  for (let attempt = 0; attempt < SPACING_TRIES && taken.length < count; attempt++) {
    const found = await fetchCatalogBatch(count - taken.length, endlessSource(swapping, taken));
    batch ??= found;
    if (found.result === "noMatch" || !found.result.length) break;
    const heardSeries = () => new Set([...heardSongs(swapping).slice(-SERIES_WAIT), ...taken.map((item) => heardOf(playOf(item)))].map((song) => song.series));
    // The picker knew about these and had nothing better.
    const known = heardSeries();
    const allowed = new Set(found.result.filter((item) => known.has(heardOf(playOf(item)).series)));
    await loadSeries(found.result.flatMap((item) => item.aniListId ?? []));
    for (const item of found.result) {
      if (!allowed.has(item) && heardSeries().has(heardOf(playOf(item)).series)) {
        repeat ??= item;
        break;
      }
      taken.push(item);
    }
  }
  if (!taken.length && repeat) taken.push(repeat);
  return taken.length ? { ...batch!, result: taken } : batch!;
}

async function topUpCatalog(): Promise<void> {
  if (getOfflineMode()) return;
  fetchingCatalog = true;
  const generation = catalogGeneration;
  try {
    const { result, note, triedTiers, dryTiers } = await fetchSpacedBatch(ENDLESS_CATALOG_BATCH);
    // The host may have stopped endless, switched source or changed the filters while this was out.
    if (!state.endless?.outsideLibrary) return;
    if (catalogGeneration !== generation) {
      staleCatalogBatch = true;
      return;
    }
    setCatalogNote({ ...note, unknownLabels: [...unknownCatalogLabels], noMatch: result === "noMatch" });
    setDryTiers(triedTiers, dryTiers);
    if (result === "noMatch") return;
    if (!result.length) return;
    const stillHasGame = state.index >= 0 && state.index < state.queue.length;
    commit(
      applyPartyCommand(
        state,
        { type: "load", cardIds: result.map((item) => item.cardId), shuffle: false, downloadedOnly: false, append: stillHasGame },
        { loaded: result },
      ),
    );
  } catch {
    // AnisongDB being down just means no new songs this round; the next change retries.
  } finally {
    fetchingCatalog = false;
    // The change that made this batch stale already tried to top up and was blocked by this fetch.
    if (staleCatalogBatch) {
      staleCatalogBatch = false;
      topUpEndless();
    }
  }
}

// The filters an endless queue draws under. They can carry thousands of list
// ids, so they live here rather than in the state every client receives.
let endlessFilters: StudyFilters | null = null;
let endlessQuery: string | undefined;
// What the running endless queue was last set to, so a resend of the same settings keeps its songs.
// Catalog songs ignore the deck, so a deck change alone keeps them too.
let endlessKey: string | null = null;

// Which kinds of song the filters let through, for the phones' opening / ending / insert box.
function endlessThemeTypes(config: PartyEndless): ThemeType[] {
  const chosen = endlessFilters ? effectiveThemeTypes(endlessFilters.themeTypes, endlessFilters.themeMix) : [];
  const allowed = chosen.length ? chosen : [...THEME_TYPES];
  if (config.outsideLibrary) return allowed.filter((type) => type !== "IN" || getIncludeInsertSongs());
  const found = new Set(listEndlessCandidates(config.scope, endlessFilters).map(({ themeType }) => themeType));
  return allowed.filter((type) => found.has(type));
}

// An endless queue keeps a few songs ready ahead of the current one. It runs
// after every change, so a skip, a jump or a removal refills it too.
function topUpEndless(): void {
  const config = state.endless;
  if (!config || toppingUp || state.summaryVisible) return;
  const hasGame = state.index >= 0 && state.index < state.queue.length;
  const upcoming = hasGame ? state.queue.length - 1 - state.index : 0;
  if (hasGame && upcoming >= ENDLESS_AHEAD) return;
  if (state.queue.length >= PARTY_LOAD_MAX) return;
  if (endlessPopular() === undefined) {
    // Each change while it loads comes through here; the first one started the lookup.
    if (config.popularityNote !== "loading") void lookUpPopular();
    return;
  }
  if (config.outsideLibrary) {
    // Nothing left to find waits for new filters rather than asking again.
    if (!fetchingCatalog && !config.catalogNote?.noMatch && !config.catalogNote?.usedUp) void topUpCatalog();
    return;
  }
  toppingUp = true;
  try {
    const { items, dryTiers } = pickLibraryItems(config, ENDLESS_BATCH);
    setDryTiers([...ENDLESS_TIERS], dryTiers);
    if (config.popularity !== "any" && endlessPopular()) setPopularityNote(items.length ? null : "none");
    if (!items.length) return;
    commit(applyPartyCommand(state, { type: "load", cardIds: items.map((item) => item.cardId), shuffle: false, downloadedOnly: config.downloadedOnly, append: hasGame }, { loaded: items }));
  } finally {
    toppingUp = false;
  }
}

// Any change can settle a vote: a new vote, but also a phone leaving.
// The saved session of each game played since the server started, so saving one again updates it.
const savedGames = new Map<number, number>();

/** Saves the game being scored; false when nothing has been played in it. */
export function savePartySession(): boolean {
  const data = toSavedSession(state);
  const { game } = state.session;
  if (!data) return false;
  savedGames.set(game, storeSession(savedGames.get(game) ?? null, data));
  return true;
}

/** A game first saves when it ends. After that only its own save is kept up to date, and one the host deleted stays deleted. */
function autoSaveSession(ended: boolean): void {
  const known = savedGames.get(state.session.game);
  try {
    if (known === undefined ? ended : sessionExists(known)) savePartySession();
  } catch (err) {
    console.error("Could not save the party session", err);
  }
}

let allTime: PartyAllTime | null = null;
export const partyAllTimeNow = (): PartyAllTime | null => allTime;

/** After saving, so the game that just ended counts too. */
function refreshAllTime(): void {
  try {
    allTime = partyAllTime(state.scoreboard.players);
  } catch (err) {
    allTime = null;
    console.error("Could not read the all-time party stats", err);
  }
}

function commit(changed: PartyGameState): void {
  const next = settleSkipVote(changed, state);
  if (next === state) return;
  const moved = next.index !== state.index || next.queue !== state.queue;
  const clipsChanged = moved || next.clipStatus !== state.clipStatus;
  const timerChanged = next.timer !== state.timer;
  const marksChanged = next.roundPoints !== state.roundPoints || next.marks !== state.marks;
  const cooldownsChanged = next.buzzCooldowns !== state.buzzCooldowns;
  const skippingChanged = next.skipping !== state.skipping;
  const typingChanged = next.typingEnabled !== state.typingEnabled;
  const autoChanged = moved || next.options.autoEffects !== state.options.autoEffects || next.keptEffects !== state.keptEffects;
  const ended = next.summaryVisible && !state.summaryVisible;
  const endedOrCorrected = next.summaryVisible && (ended || next.session !== state.session || next.scoreboard.players !== state.scoreboard.players);
  if (next.keptEffects !== state.keptEffects) storeKeptEffects(next.keptEffects);
  state = next;
  if (moved) {
    prefetchAround(state);
    void downloadUpcoming();
  }
  if (timerChanged) scheduleTimer();
  if (marksChanged) scheduleVideoMarks();
  if (cooldownsChanged) scheduleCooldown();
  if (skippingChanged) scheduleSkip();
  countEndlessPlay();
  if (endedOrCorrected) {
    autoSaveSession(ended);
    refreshAllTime();
  }
  for (const listener of listeners) listener(state);
  topUpEndless();
  if (moved) void fillCatalogFacts();
  if (moved || typingChanged) void loadTypingSeries();
  if (autoChanged) syncAutoEffects();
  if (clipsChanged) void censorRunner.sync();
}

type Series = Pick<SeriesLookup, "shows" | "names">;
const NO_SERIES: Series = { shows: [], names: [] };
const knownSeries = new Map<number, Series>();
const seriesLookups = new Map<number, Promise<Series>>();
const SERIES_RETRY_MS = 4000;

function themeHistoryOf({ aniListId, answer, video }: PartyQueueItem, shows: SeriesShow[]) {
  if (video) return [];
  return buildThemeHistory(shows, {
    aniListId: aniListId ?? null,
    animeTitle: answer.animeTitleRomaji,
    songTitle: answer.songTitle,
    artistName: answer.artistName,
    themeSlot: answer.themeSlot,
  });
}

/** A song from the phone's log with its show's openings and endings; null for one not played yet. */
export async function playedSongDetail(number: number) {
  const item = playedPartyItem(state, number);
  if (!item) return null;
  const { shows } = item.aniListId === undefined ? NO_SERIES : await seriesOf(item.aniListId);
  return phoneSongDetail(item, themeHistoryOf(item, shows), state.revealFields);
}

/** AMQ mode accepts a parent show's title and a series-wide number, so its songs need their lists before the reveal. */
async function loadTypingSeries(): Promise<void> {
  const ids = typingSeriesIds(state);
  if (!ids.length) return;
  const item = currentPartyItem(state);
  if (item) await fillThemeHistory(item.token);
  for (const id of ids) await seriesOf(id);
}

/** Loads on a host request, or by itself in AMQ mode. Ignore responses for a different song. */
async function fillThemeHistory(token: string): Promise<void> {
  const item = currentPartyItem(state);
  if (!item || item.video || item.token !== token || state.themeHistory?.token === token) return;
  const { shows, names } = item.aniListId === undefined ? NO_SERIES : await seriesOf(item.aniListId);
  commit(withThemeHistory(state, token, themeHistoryOf(item, shows), parentShowNames(item.answer, names)));
}

function seriesOf(aniListId: number): Promise<Series> {
  const known = knownSeries.get(aniListId);
  if (known) {
    commit(withSeriesStatus(state, aniListId, "ready"));
    return Promise.resolve(known);
  }
  const running = seriesLookups.get(aniListId);
  if (running) return running;
  const lookup = lookUpSeries(aniListId)
    // Without this the song panel would say it is still looking for as long as the song is on.
    .catch((error: unknown) => {
      console.warn(`Openings and endings: ${error instanceof Error ? error.message : "lookup failed"}`);
      commit(withSeriesStatus(state, aniListId, "partial"));
      return NO_SERIES;
    })
    .finally(() => seriesLookups.delete(aniListId));
  seriesLookups.set(aniListId, lookup);
  return lookup;
}

async function lookUpSeries(aniListId: number): Promise<Series> {
  commit(withSeriesStatus(state, aniListId, "loading"));
  let { shows, names, complete } = await loadSeriesShows(aniListId);
  if (!complete && !getOfflineMode()) {
    await new Promise((resolve) => setTimeout(resolve, SERIES_RETRY_MS));
    const again = await loadSeriesShows(aniListId, true);
    if (again.complete || again.shows.length >= shows.length) ({ shows, names, complete } = again);
  }
  // An incomplete list is tried again the next time the show comes up.
  if (complete) knownSeries.set(aniListId, { shows, names });
  commit(withSeriesStatus(state, aniListId, complete ? "ready" : "partial"));
  return { shows, names };
}

interface CatalogShowFacts {
  details: PartyAnimeDetails;
  studios: string[];
  coverImageUrl: string | null;
}
// Facts for catalog songs' shows, kept for the session; null means AniList had none.
const catalogShowFacts = new Map<number, CatalogShowFacts | null>();
let fillingFacts = false;

function catalogIdsWithoutFacts(): number[] {
  const ids = state.queue.flatMap((item) => (item.cardId < 0 && item.aniListId !== undefined && !catalogShowFacts.has(item.aniListId) ? [item.aniListId] : []));
  return [...new Set(ids)];
}

// A show already in the library has its details stored, so it needs no AniList call.
function storedShowFacts(aniListIds: number[]): Map<number, CatalogShowFacts> {
  const rows = db
    .select({
      aniListId: anime.aniListId,
      year: anime.year,
      season: anime.season,
      format: anime.format,
      averageScore: anime.averageScore,
      genres: anime.genres,
      tags: anime.tags,
      studios: anime.studios,
      coverImageUrl: animeCoverUrl,
      checkedAt: anime.aniListDetailsCheckedAt,
    })
    .from(anime)
    .where(inArray(anime.aniListId, aniListIds))
    .all();
  return new Map(rows.filter((row) => row.checkedAt !== null).map(({ aniListId, studios, coverImageUrl, checkedAt: _checked, ...details }) => [aniListId, { details, studios, coverImageUrl }]));
}

/**
 * Catalog songs arrive with only AMQ's season label. This fills in format,
 * studios, score, tags and the cover for the reveal (and lightning hints), from the
 * library when it has the show, else one batched AniList request.
 */
async function fillCatalogFacts(): Promise<void> {
  if (fillingFacts) return;
  const missing = catalogIdsWithoutFacts();
  if (!missing.length) return;
  fillingFacts = true;
  try {
    for (const [id, facts] of storedShowFacts(missing)) catalogShowFacts.set(id, facts);
    const remote = missing.filter((id) => !catalogShowFacts.has(id));
    if (remote.length && !getOfflineMode()) {
      const covers = new Map<number, string>();
      const fetched = await fetchAnimeDetailsByIds(remote, covers);
      for (const id of remote) {
        const found = fetched.get(id);
        catalogShowFacts.set(id, found ? { details: found, studios: found.studios, coverImageUrl: covers.get(id) ?? null } : null);
      }
    }
  } catch {
    // AniList being down leaves these songs with their season and year only.
  } finally {
    fillingFacts = false;
  }
  applyCatalogFacts();
  // Songs queued while this was out; ids just tried and not found are cached, so this ends.
  if (!getOfflineMode() && catalogIdsWithoutFacts().some((id) => !missing.includes(id))) void fillCatalogFacts();
}

function applyCatalogFacts(): void {
  let changed = false;
  const queue = state.queue.map((item) => {
    const found = item.cardId < 0 && item.aniListId !== undefined ? catalogShowFacts.get(item.aniListId) : undefined;
    if (!found || item.details !== EMPTY_DETAILS) return item;
    changed = true;
    const facts = partyAnswerFacts(found.details, found.studios);
    const { year, season } = item.answer.facts;
    return {
      ...item,
      details: found.details,
      answer: { ...item.answer, coverImageUrl: found.coverImageUrl, facts: { ...facts, year: facts.year ?? year, season: facts.season ?? season } },
    };
  });
  if (changed) commit({ ...state, queue, version: state.version + 1 });
}

function localFileUsable(path: string): boolean {
  return localMediaAvailable(path);
}

function loadAnimeDetails(animeIds: number[]): Map<number, PartyAnimeDetails> {
  if (!animeIds.length) return new Map();
  const rows = db
    .select({
      id: anime.id,
      year: anime.year,
      season: anime.season,
      format: anime.format,
      averageScore: anime.averageScore,
      genres: anime.genres,
      tags: anime.tags,
    })
    .from(anime)
    .where(inArray(anime.id, [...new Set(animeIds)]))
    .all();
  return new Map(rows.map(({ id, ...details }) => [id, details]));
}

export function resolveQueue(cardIds: number[], downloadedOnly: boolean): { items: PartyQueueItem[]; skipped: number } {
  const settings = { clipSource: QUEUE_CLIP_SOURCE, playbackMode: getPlaybackMode(), downloadedOnly, offlineMode: getOfflineMode() };
  const cards = getCardsByIds(cardIds);
  const byId = new Map(cards.map((card) => [card.id, card]));
  const details = loadAnimeDetails(cards.map((card) => card.animeId));
  const items: PartyQueueItem[] = [];
  for (const id of cardIds) {
    const card = byId.get(id);
    const clip = card ? pickPartyClip(card, settings, localFileUsable) : null;
    if (card && clip) {
      items.push(withAutoMark(toQueueItem(card, clip, randomBytes(12).toString("hex"), details.get(card.animeId) ?? EMPTY_DETAILS)));
    }
  }
  return { items, skipped: cardIds.length - items.length };
}

// More than a question needs, since other seasons of the same show are left out later.
const TITLE_DECOYS = 9;

// Decoy titles come from every show in the library, so a catalog song still
// gets real options even though it has no card.
function similarTitles(item: PartyQueueItem): string[] {
  const rows = db
    .select({
      title: anime.titleEnglish,
      year: anime.year,
      season: anime.season,
      format: anime.format,
      averageScore: anime.averageScore,
      genres: anime.genres,
      tags: anime.tags,
    })
    .from(anime)
    .all();
  const candidates: ChoiceCandidate[] = rows.map(({ title, ...details }) => ({ title, details }));
  return pickChoices(item.answer.animeTitleEnglish, item.details, candidates, item.token, TITLE_DECOYS + 1).filter((title) => title !== item.answer.animeTitleEnglish);
}

function libraryNames(category: NameCategory, item: PartyQueueItem): string[] {
  if (category === "title") return similarTitles(item);
  let names: string[];
  if (category === "song") names = db.select({ name: song.title }).from(song).all().map((row) => row.name);
  else if (category === "artist") names = db.select({ name: artist.name }).from(artist).all().map((row) => row.name).filter((name) => name !== "Unknown Artist");
  else names = db.select({ studios: anime.studios }).from(anime).all().flatMap((row) => row.studios);
  return shuffleNames([...new Set(names)], item.token);
}

// One request covers every name question about a song, so switching between them is instant.
const writtenDecoys = new Map<string, Promise<ChoiceDecoys | null>>();

function decoysFor(item: PartyQueueItem): Promise<ChoiceDecoys | null> {
  if (getOfflineMode()) return Promise.resolve(null);
  const known = writtenDecoys.get(item.token);
  if (known) return known;
  const asked = writeChoiceDecoys(item.answer).catch((error: unknown) => {
    console.warn(`Multiple choice: ${error instanceof Error ? error.message : "Claude failed"}; using names from the library`);
    writtenDecoys.delete(item.token);
    return null;
  });
  writtenDecoys.set(item.token, asked);
  return asked;
}

// Bumped by every multiple choice command, so options for a question since changed or closed are dropped.
let choiceRequest = 0;

function openChoices(command: Extract<PartyCommand, { type: "choices" }>): { changed: boolean } {
  const item = currentPartyItem(state);
  if (!item || item.video || state.phase !== "guessing") return { changed: false };
  const category = command.category ?? state.choiceCategory;
  if (!isNameCategory(category)) {
    const choices = numberChoices(category, item.answer, new Date().getFullYear());
    if (!choices) return { changed: false };
    choiceRequest++;
    commit(applyPartyCommand(state, command, { choices }));
    return { changed: true };
  }
  if (!rightNames(category, item.answer).length) return { changed: false };
  choiceRequest++;
  commit(applyPartyCommand(state, command));
  void writeChoices(item, category, choiceRequest);
  return { changed: true };
}

async function writeChoices(item: PartyQueueItem, category: NameCategory, request: number): Promise<void> {
  const decoys = await decoysFor(item);
  // A host asking names on one song usually does on the next, so that one is ready when they ask.
  const upNext = state.queue[state.index + 1];
  if (upNext) void decoysFor(upNext);
  // A move or a reveal closes the wait, so choicesReady does nothing then.
  if (request !== choiceRequest) return;
  const choices = nameChoices(category, item.answer, decoys?.[category] ?? [], libraryNames(category, item), item.token);
  commit(applyPartyCommand(state, { type: "choicesReady", choices }));
}

export function runPartyCommand(command: PartyCommand): { loaded?: number; moved?: number; skipped?: number; changed?: boolean } {
  ensureRulesLoaded();
  if (command.type === "rules") storeSavedRules(command.text, command.colors);
  if (command.type === "displayTheme") storeSavedDisplayTheme(command.theme);
  if (command.type === "points") storeSavedPoints(command.points);
  if (command.type === "options") storePartyOptions(command.options);
  if (command.type === "scoresOnReveal") storeScoresOnReveal(command.enabled);
  if (command.type === "censorSettings") {
    storeCensorSettings(command.settings);
    commit(applyPartyCommand(state, command));
    censorRunner.settingsChanged();
    return {};
  }
  if (command.type === "loadHistory") {
    void fillThemeHistory(command.token);
    return {};
  }
  if (command.type === "censorScan") {
    void censorRunner.request(command.index);
    return {};
  }
  if (command.type === "censorRemove") {
    censorRunner.removeBox(command.index, command.box);
    return {};
  }
  if (command.type === "choices" && command.enabled) {
    return openChoices(command);
  }
  if (command.type === "choices") choiceRequest++;
  if (command.type === "endlessDownloaded") {
    if (!state.endless) return {};
    return runPartyCommand({ type: "endless", config: { ...state.endless, downloadedOnly: command.enabled }, filters: endlessQuery });
  }
  if (command.type === "endless") {
    if (command.config?.outsideLibrary) assertOnline();
    const parsed = parseStudyFilters(command.filters);
    endlessFilters = "error" in parsed ? null : parsed.filters;
    endlessQuery = command.filters;
    catalogGeneration++;
    // Start loading the popularity ranking now, so it is usually ready by the second batch.
    // A show pool goes by popularity cutoffs instead, and the ranking's 20 requests would eat its AniList allowance.
    if (command.config?.outsideLibrary && command.config.difficulties !== null && command.config.popularity === "any" && !hasShowFilters(endlessFilters)) currentRanking();
    const { filters, config, ...plain } = command;
    const key = config
      ? JSON.stringify([config.difficulties, config.downloadedOnly, config.popularity, config.outsideLibrary, config.outsideLibrary ? null : config.scope, filters ?? null])
      : null;
    const keepUpcoming = key !== null && key === endlessKey;
    endlessKey = key;
    if (!keepUpcoming) {
      unknownCatalogLabels = new Set();
      resetCatalogPicker();
    }
    // What the filters could not do still holds; the song counts belong to the old choice.
    const { notApplied = [], unknownLabels = [] } = (keepUpcoming && state.endless?.catalogNote) || {};
    const catalogNote: PartyCatalogNote | null = config?.outsideLibrary ? { ...EMPTY_CATALOG_NOTE, notApplied, unknownLabels } : null;
    commit(applyPartyCommand(state, { ...plain, config: config ? { ...config, catalogNote, themeTypes: endlessThemeTypes(config) } : null }, { keepUpcoming }));
    return {};
  }
  if (command.type === "queueReroll") return rerollQueueItem(command.index);
  if (command.type === "queueRetry") {
    retryQueueItem(command.index);
    return {};
  }
  if (command.type === "queueSwapSource") {
    void swapQueueSource(command.index);
    return {};
  }
  if (command.type === "changeSource") return { changed: changeCurrentSource() };
  if (command.type !== "load") {
    commit(applyPartyCommand(state, command));
    if (command.type === "showList" && state.showList) {
      const item = currentPartyItem(state);
      if (item) void fillThemeHistory(item.token);
    }
    return {};
  }
  const hasGame = state.index >= 0 && state.index < state.queue.length;
  if (command.append && hasGame) return placeCards(command);
  const { items, skipped } = resolveQueue(command.cardIds, command.downloadedOnly === true);
  commit(applyPartyCommand(state, command, { loaded: items }));
  return { loaded: items.length, skipped };
}

/** After a card's clip is saved locally, its copies still waiting in the queue play the file. */
export function playDownloadedCard(cardId: number): void {
  const card = getCardsByIds([cardId])[0];
  if (!card) return;
  const settings = { clipSource: QUEUE_CLIP_SOURCE, playbackMode: getPlaybackMode(), offlineMode: getOfflineMode() };
  const clip = pickPartyClip(card, settings, localFileUsable);
  if (clip?.source.type !== "local") return;
  let next = state;
  for (const item of state.queue.slice(state.index + 1)) {
    if (item.cardId === cardId && item.clip.source.type === "remote") next = withLocalClip(next, item.token, clip);
  }
  if (next !== state) commit(next);
}

// Songs already waiting are moved rather than re-resolved, and the song on
// screen is left alone, so the counts describe what actually happened.
function placeCards(command: Extract<PartyCommand, { type: "load" }>): { loaded: number; moved: number; skipped: number } {
  const upcoming = upcomingCardIds(state);
  const currentId = state.queue[state.index]?.cardId;
  const wanted = command.cardIds.filter((id) => id !== currentId);
  const fresh = wanted.filter((id) => !upcoming.has(id)).slice(0, Math.max(0, PARTY_LOAD_MAX - state.queue.length));
  const moved = wanted.filter((id) => upcoming.has(id)).length;
  if (!fresh.length && !moved) return { loaded: 0, moved: 0, skipped: 0 };
  const { items, skipped } = fresh.length ? resolveQueue(fresh, command.downloadedOnly === true) : { items: [], skipped: 0 };
  commit(applyPartyCommand(state, command, { loaded: items.map((item) => ({ ...item, manual: true })) }));
  return { loaded: items.length, moved, skipped };
}

// Moves the song on screen to its next playable clip (local file, stream, video,
// audio), for a clip that is slow or will not play. A song straight from the
// catalog has only the one clip it was added with.
function changeCurrentSource(): boolean {
  const item = currentPartyItem(state);
  if (!item || item.cardId <= 0) return false;
  const card = getCardsByIds([item.cardId])[0];
  if (!card) return false;
  const clips = listPartyClips(card, { clipSource: getClipSource(), playbackMode: getPlaybackMode(), offlineMode: getOfflineMode() }, localFileUsable);
  const clip = nextPartyClip(clips, item.clip);
  if (!clip) return false;
  commit(applyPartyCommand(state, { type: "changeSource" }, { loaded: [{ ...item, clip, token: randomBytes(12).toString("hex") }] }));
  return true;
}

// Swaps an upcoming song for another pick, following the endless settings when
// they are on and otherwise drawing from the whole library.
function rerollQueueItem(index: number): { loaded: number } {
  if (!(index > state.index && index < state.queue.length)) return { loaded: 0 };
  const config = state.endless;
  if (config?.outsideLibrary) {
    void rerollCatalogItem(index);
    return { loaded: 0 };
  }
  const { items } = pickLibraryItems(config, 1, index);
  if (!items.length) return { loaded: 0 };
  commit(applyPartyCommand(state, { type: "queueReroll", index }, { loaded: items }));
  return { loaded: 1 };
}

async function rerollCatalogItem(index: number): Promise<void> {
  try {
    const generation = catalogGeneration;
    const token = state.queue[index]?.token;
    const { result } = await fetchSpacedBatch(1, index);
    if (catalogGeneration !== generation || state.queue[index]?.token !== token || result === "noMatch" || !result.length) return;
    commit(applyPartyCommand(state, { type: "queueReroll", index }, { loaded: result.slice(0, 1) }));
  } catch {
    // The song stays when AnisongDB cannot answer.
  }
}

// Phones joining through the player door (feature 90a).
export const partyPlayers = createPlayerRegistry({
  getPlayers: () => state.scoreboard.players,
  apply: (command) => commit(applyPartyCommand(state, command)),
});

function videoItem(video: PartyVideo): PartyQueueItem {
  return {
    token: randomBytes(12).toString("hex"),
    cardId: partyVideoCardId(video.id),
    video: { id: video.id },
    clip: { kind: "video", source: { type: "local", path: partyVideoPath(video.id) } },
    details: EMPTY_DETAILS,
    manual: true,
    answer: {
      animeTitleEnglish: video.title,
      animeTitleRomaji: video.title,
      animeTitleNative: video.title,
      songTitle: "YouTube video",
      artistName: video.channel,
      themeSlot: "",
      coverImageUrl: null,
      facts: EMPTY_ANSWER_FACTS,
    },
  };
}

/** Plays a saved video now or puts it at the end of the queue; false when it is already playing. */
export function queuePartyVideo(video: PartyVideo, when: "now" | "end"): boolean {
  ensureRulesLoaded();
  const item = videoItem(video);
  const current = currentPartyItem(state);
  if (current?.cardId === item.cardId) return false;
  commit(applyPartyCommand(state, { type: "load", cardIds: [item.cardId], append: true, position: when === "now" ? "next" : "end" }, { loaded: [item] }));
  if (when === "now") {
    if (current && state.queue[state.index + 1]?.cardId === item.cardId) commit(applyPartyCommand(state, { type: "next" }));
    commit(applyPartyCommand(state, { type: "play" }));
  }
  return true;
}

/** Whether a saved video is on screen or still to come. */
export function isVideoInGame(id: string): boolean {
  return state.queue.slice(Math.max(state.index, 0)).some((item) => item.video?.id === id);
}

/** What the display shows: the online address alone when there is one, since it works for everyone. */
export function partyDisplayJoinInfo(): PartyJoinInfo {
  const onlineUrl = tunnel.url();
  return onlineUrl ? { urls: [onlineUrl] } : partyJoinInfo();
}

export function partyJoinInfo(): PartyJoinInfo {
  const urls = (process.env.GAQ_PARTY_PLAYER_URLS ?? "").split(",").filter(Boolean);
  return { urls };
}

/** A phone's buzz; true when that player is now answering or in line to. */
export function buzzParty(playerId: number): boolean {
  const { position } = state;
  // The display reports once a second; the song has played on since.
  const heard = state.playing && position?.playing ? Math.round((position.elapsed + (Date.now() - positionAt) / 1000) * 10) / 10 : undefined;
  commit(applyPartyCommand(state, { type: "buzz", playerId, heard }));
  return state.buzz.playerId === playerId || state.buzz.waiting.includes(playerId);
}

/** A phone's multiple-choice pick; true when it was recorded as that player's answer. */
export function pickPartyChoice(playerId: number, pick: number): boolean {
  commit(applyPartyCommand(state, { type: "choicePick", playerId, pick }));
  return state.choicePicks[playerId] === pick;
}

/** Direct skips need a grant. Ordinary votes never exercise it implicitly. */
export function votePartySkip(playerId: number, song: number, on: boolean, direct = false): void {
  commit(applyPartyCommand(state, direct ? { type: "playerSkip", playerId, song } : { type: "skipVote", playerId, song, on }));
}

/** What a phone has typed so far; true when it was kept for the song on screen. */
export function typePartyAnswer(playerId: number, song: number, answer: TypedAnswer, ready: boolean): boolean {
  let next = applyPartyCommand(state, { type: "typedAnswer", playerId, song, answer, ready });
  // Until the song's list arrives, grade with what is saved locally.
  if (next !== state && !next.typedContext && !next.themeHistory) {
    const item = currentPartyItem(next);
    const saved = item?.aniListId === undefined ? null : knownSeries.get(item.aniListId) ?? savedSeries(item.aniListId);
    next = { ...next, typedContext: item && saved ? {
      parents: parentShowNames(item.answer, saved.names),
      overall: themeNote(themeHistoryOf(item, saved.shows))?.overall,
    } : {} };
  }
  commit(next);
  return state.typed[playerId] === answer;
}

export function askForShot(): number {
  commit({ ...state, shotSeq: state.shotSeq + 1, version: state.version + 1 });
  return state.shotSeq;
}

/** A step of the team event; false when the game would not take it. */
export function runTeamEvent(command: PartyCommand | PartyInternalCommand, songs?: PartyQueueItem[]): boolean {
  ensureRulesLoaded();
  const before = state;
  commit(applyPartyCommand(state, command, { loaded: songs }));
  return state !== before;
}

/** The choices songs are drawn by right now: endless's own, or the whole library while it is off. */
export function endlessSongChoices(): EndlessPresetSettings {
  const config = state.endless;
  if (!config) return { difficulties: null, downloadedOnly: false, outsideLibrary: false, popularity: "any", deckId: null, filters: null };
  const { difficulties, downloadedOnly, outsideLibrary, popularity, scope } = config;
  return { difficulties, downloadedOnly, outsideLibrary, popularity, deckId: scope.type === "created" ? scope.id : null, filters: endlessFilters };
}

export function setPartyLoot(status: PartyLootStatus | null): void {
  commit(applyPartyCommand(state, { type: "loot", status }));
}

/** Carries a card edit into the running queue so the host list shows it. */
export function applyPartyCardEdit(edit: { cardId: number; songTitle: string; themeSlot: string; artistName: string }): void {
  commit(applyPartyCommand(state, { type: "cardEdited", ...edit }));
}

export function findPartyItemByToken(token: string): PartyQueueItem | null {
  return state.queue.find((item) => item.token === token) ?? null;
}

// Only the current item's reports count; a late one from the previous clip
// is dropped. No version bump: the display view is unchanged, so its stream
// stays quiet while the host's stream carries the new position.
let displayLead: DisplayLead | null = null;
let positionAt = 0;

export function reportPartyPosition(position: PartyPosition, from: DisplayReporter): boolean {
  if (currentPartyItem(state)?.token !== position.token) return false;
  const next = nextDisplayLead(displayLead, from, Date.now());
  displayLead = next.lead;
  if (!next.accepted) return false;
  positionAt = Date.now();
  commit({ ...state, position });
  if (position.failed) commit(withClipStatus(state, position.token, "failed"));
  else if (position.playing && position.elapsed > 0 && state.clipStatus[position.token] === "failed") {
    commit(withClipStatus(state, position.token, "ready"));
  }
  if (shouldRevealEarly(state)) commit(applyPartyCommand(state, { type: "reveal" }));
  driveLightning();
  driveAutoAdvance(position);
  return true;
}

// A lightning round advances itself from the display's play time, which only
// arrives with these reports, so this is where it steps.
function driveLightning(): void {
  if (state.summaryVisible) return;
  const step = lightningStep(state);
  if (step === "reveal") commit(applyPartyCommand(state, { type: "reveal" }));
  else if (step === "next") commit(applyPartyCommand(applyPartyCommand(state, { type: "next" }), { type: "play" }));
  else if (step === "stop") commit(applyPartyCommand(applyPartyCommand(state, { type: "pause" }), { type: "summary", visible: true }));
}

// How long the answer stays up when a song ends unrevealed, and the pause
// before moving on from one that was already revealed.
const END_REVEAL_HOLD_MS = 6000;
const END_REVEALED_HOLD_MS = 1500;
let endedToken: string | null = null;

// A song that plays to its end moves the game on by itself: reveal it first if
// the host has not, then go to the next song and keep playing. Lightning rounds
// run their own clock, and a player answering a buzz is the host's to judge.
function driveAutoAdvance(position: PartyPosition): void {
  if (!position.ended && endedToken === position.token) endedToken = null;
  if (position.ended && state.summaryVisible) {
    if (state.playing) commit(applyPartyCommand(state, { type: "pause" }));
    return;
  }
  if (!position.ended || !(state.autoAdvance || state.skipping) || state.lightning || state.buzz.playerId !== null) return;
  if (endedToken === position.token) return;
  endedToken = position.token;
  const wasRevealed = state.phase === "revealed";
  if (!wasRevealed) commit(applyPartyCommand(state, { type: "reveal" }));
  setTimeout(
    () => {
      if (state.summaryVisible || currentPartyItem(state)?.token !== position.token || !(state.autoAdvance || state.skipping)) return;
      commit(applyPartyCommand(applyPartyCommand(state, { type: "next" }), { type: "play" }));
    },
    wasRevealed ? END_REVEALED_HOLD_MS : END_REVEAL_HOLD_MS,
  );
}
