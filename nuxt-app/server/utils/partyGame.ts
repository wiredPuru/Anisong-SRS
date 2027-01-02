import { RULES_MAX, sliceColors, validColors, type RuleColor } from "../../shared/partyRules.ts";
import type { CardWithDetails } from "./cards.ts";
import type { TeamDraw } from "./partyTeamDraw.ts";
import { adjustTeam, markTeam, pickCaptains, replaceCaptains, smallestTeam, TEAM_DRAW_MS, TEAM_NAMING_MS, teamEventEarned, teamEventResults, teamEventView, teamMarks, teamScore, teamSongMarks, type PartyTeamEvent, type TeamEventView } from "./partyTeamEvent.ts";
import { partyCoverPath } from "./partyCoverPath.ts";
import { EMPTY_ANSWER_FACTS, partyAnswerFacts, type PartyAnswerFacts } from "./partyAnswerFacts.ts";
import { type ClipSource, isAnimethemesUrl, isClipUrlAllowed } from "./clipSource.ts";
import { isChoiceCategory, isNameCategory, pickAllowed, type NumberGuess, type ChoiceCategory, type PartyChoices } from "./partyChoices.ts";
import { DEFAULT_POINTS, isPartyMark, numberResult, parsePartyPoints, type NumberPoints, type NumberResult, type PartyMark, type PartyPoints } from "./partyPoints.ts";
import { THEME_TYPES, type ThemeType } from "./studyFilters.ts";
import { typeOfSlot } from "./themeMix.ts";
import { TYPED_FIELDS, typedIsRight, type TypedAnswer, type TypedContext, type TypedField } from "./partyTyping.ts";
import type { PartyCensorBox } from "./partyCensorScan.ts";
import { funStats, type PartyFunStat } from "./partyFunStats.ts";
import { currentSession, EMPTY_SESSION, recordSession, renameSessionToken, sessionPoints, songScorers, startSessionGame, type PartySession, type PartySongScorer } from "./partySessionLog.ts";
import { changeEffects, changeKept, oneEffect, rollBubbles, rollEffects, unrolled } from "./partyEffectRules.ts";
import { DEFAULT_PARTY_OPTIONS, parseBubbles, parsePartyOptions, type PartyBubbles, type PartyOptions } from "./partyOptions.ts";
import { otherUses, type PartyHistoryShow } from "./partyThemeHistory.ts";
import { themeNote, type PartyThemeNote } from "./partyThemeNote.ts";
import { parseSongPopularity, type SongPopularity } from "./songPopularity.ts";
import { DEFAULT_SCAN_LEVELS, parseScanLevels, SCAN_LEVELS, type ScanLevel } from "./scanLevels.ts";
import { parseDifficulties, type DifficultyWeights, type EndlessTier } from "./difficultyMix.ts";
import { EMPTY_DETAILS, lightningHints, type PartyAnimeDetails, type PartyHints } from "./partyLightning.ts";

export type PartyPhase = "idle" | "guessing" | "revealed";
export type PartyPicture = "video" | "blackout" | "cover" | "bubbles" | "music";
export const LIGHTNING_MODES = ["regular", "blind", "peek", "cover", "clues", "tags", "title"] as const;
export type PartyLightningMode = (typeof LIGHTNING_MODES)[number];
export { RULES_MAX };
/** The host's house rules text; where and whether the display shows it is the display's own layout. */

export interface PartyEndless {
  /** A weight per ticked difficulty; null is Random. */
  difficulties: DifficultyWeights | null;
  downloadedOnly: boolean;
  /** Only songs people on AnimeThemes save to their playlists, or any. */
  popularity: SongPopularity;
  /** Set by the server while that choice cannot be followed: still looking the songs up, no answer, or none left in the library. */
  popularityNote?: "loading" | "unavailable" | "none" | null;
  /** Draw from AnisongDB's whole catalog instead of the library's cards. */
  outsideLibrary: boolean;
  /** Which cards a library queue draws from. */
  scope: { type: "all" } | { type: "created"; id: number };
  /** Study filters narrow the draw; the filters themselves stay on the server. */
  filtered: boolean;
  /** Set by the server for catalog songs: what the filters could not do. */
  catalogNote?: PartyCatalogNote | null;
  /** Set by the server for a mix: ticked difficulties with no song left to add. */
  dryTiers?: EndlessTier[];
  /** Set by the server: the kinds of song its filters can bring up. */
  themeTypes?: ThemeType[];
}

export interface PartyCatalogNote {
  /** Set filters outside-library songs are not checked against, e.g. "Studio". */
  notApplied: string[];
  /** Genres and tags AnisongDB did not know, left out of the request. */
  unknownLabels: string[];
  /** AnisongDB has no songs matching the filters. */
  noMatch: boolean;
  /** The AniList popularity ranking was not ready, so the tier used guess rate alone. */
  rankingUnavailable: boolean;
  /** Songs matching the filters, once every match is known; null while more may exist. */
  matching: number | null;
  /** Every matching song has been in the queue. */
  usedUp: boolean;
}

/** Looting mode: finding songs, waiting for the host, collecting, or stopped with nobody able to move. */
export type PartyLootPhase = "preparing" | "ready" | "looting" | "over";
/** The box everyone walks around in. Where each player is stays out of the game state, which every change re-sends. */
export interface PartyLootStatus {
  phase: PartyLootPhase;
  /** Shows asked for, and how many were found with a song that fits. */
  wanted: number;
  found: number;
  /** Songs each player can hold. */
  carry: number;
  /** How long the round lasts, and when the running one is over. */
  seconds: number;
  endsAt: number | null;
  /** Why the box has no songs. */
  error: string | null;
}

/** Which parts of the answer the reveal shows. */
export interface PartyRevealFields {
  anime: boolean;
  artist: boolean;
  song: boolean;
  slot: boolean;
}
export const ALL_REVEAL_FIELDS: PartyRevealFields = { anime: true, artist: true, song: true, slot: true };
/** How the display dresses its panels: plain black and white, frosted glass, or the original moe look. */
// The client keeps the matching list, with labels and looks, in app/utils/partyThemes.ts.
export const DISPLAY_THEMES = ["neutral", "glass", "moe", "christmas"] as const;
export type PartyDisplayTheme = (typeof DISPLAY_THEMES)[number];

export function isDisplayTheme(value: unknown): value is PartyDisplayTheme {
  return DISPLAY_THEMES.includes(value as PartyDisplayTheme);
}
/** With auto-advance on, the answer shows this many seconds before the clip ends. */
export const AUTO_REVEAL_LEAD_SECONDS = 5;

/** A hint mode the host turns on for the current song only, with no timed round around it. */
export interface PartyLive {
  mode: Exclude<PartyLightningMode, "regular">;
  guessSeconds: number;
  /** Play time when it was turned on; hints and the picture count up from here. */
  offset: number;
}

export interface PartyLightning {
  mode: PartyLightningMode;
  guessSeconds: number;
  revealSeconds: number;
}
export interface PartyEffects {
  blur: number;
  pixelate: number;
  decay: boolean;
  decaySeconds: number;
  muted: boolean;
  picture: PartyPicture;
  // One of blur, pixelate or bubbles, picked as each song starts.
  random?: boolean;
}
export type PartyClipSource = { type: "local"; path: string } | { type: "remote"; url: string };
export interface PartyClip {
  kind: "video" | "audio";
  source: PartyClipSource;
}
export interface PartyAnswer {
  animeTitleEnglish: string;
  animeTitleRomaji: string;
  animeTitleNative: string;
  songTitle: string;
  artistName: string;
  themeSlot: string;
  coverImageUrl: string | null;
  facts: PartyAnswerFacts;
}
export interface PartyTimer {
  seconds: number;
  endsAt: number;
  autoReveal: boolean;
}
export interface PartyPlayer {
  id: number;
  name: string;
  score: number;
  // Joined from a phone through the player door (feature 90a), rather than
  // typed in by the host. Only a phone player can be connected.
  phone: boolean;
  connected: boolean;
  /** Members share their team's total on the scoreboard. */
  teamId: number | null;
}
export interface PartyTeam {
  id: number;
  name: string;
}
/** A scoreboard line: one player, or a team with its members' combined score. */
export interface PartyScoreRow {
  id: number;
  name: string;
  score: number;
  members?: string[];
  // A team's players with their own scores, best first.
  memberRows?: { id: number; name: string; score: number }[];
}
/** The vote on a revealed song: who counts as having voted, and how many it takes. */
export interface PartySkipVote {
  votes: number[];
  needed: number;
}
/** Points for the current song are multiplied; with risk, a wrong buzz costs the same multiple. */
export interface PartyStake {
  multiplier: number;
  risk: boolean;
  /** Whose points count; null means whoever scores. */
  playerId: number | null;
}
export const TEAM_LIMIT = 10;
export interface PartyScoreboard {
  players: PartyPlayer[];
  teams: PartyTeam[];
  nextTeamId: number;
  visible: boolean;
}
export interface PartyBanner {
  text: string;
  shownAt: number;
}
export interface PartyMusic {
  enabled: boolean;
  volume: number;
}
/** Who is answering the current song from a phone buzzer (feature 90b). */
export interface PartyBuzz {
  playerId: number | null;
  // Buzzed while someone was answering, in order; empty when no one is.
  waiting: number[];
  // Buzzed and got it wrong: no second buzz on this song.
  lockedOut: number[];
  winnerId: number | null;
}
export const NO_BUZZ: PartyBuzz = { playerId: null, waiting: [], lockedOut: [], winnerId: null };
/** What a player was marked right for on one song, and the points each mark gave. */
export type PartyMarks = Partial<Record<PartyMark, number>>;
/** A player's net points on the current song, as the display lists them (feature 91a). */
export interface PartyRoundPoint {
  id: number;
  name: string;
  points: number;
  /** What the player was marked right for on this song. */
  marks: PartyMark[];
}

export interface PartyQueueItem {
  token: string;
  cardId: number;
  // Host-only, for linking to the main app. Absent on catalog songs, which no
  // library artist row backs.
  artistId?: number;
  clip: PartyClip;
  answer: PartyAnswer;
  // Only ever shown as lightning hints, and only as far as play time allows.
  details: PartyAnimeDetails;
  // Added by the host into a running game, so an endless queue still lists it.
  manual?: boolean;
  // Set for this song alone.
  effects?: PartyEffects;
  // Who set (or cleared) them: the host's choice stands, an automatic one can be redone.
  effectsFrom?: "host" | "auto";
  // The show's AniList id: the host's AniList link, catalog facts, and Switch source use it.
  aniListId?: number;
  /** A saved YouTube video: one long item holding many questions, with no answer of its own to reveal. */
  video?: { id: string };
  // The host switched this song to a provider the Clip source setting excludes; it plays anyway.
  clipOverride?: boolean;
  /** Who collected it in the looting box, and what scoring on it is worth to them on top. */
  loot?: { playerId: number; bonus: number };
  /** The team event it is played in, by id. */
  teamEvent?: number;
  /** The difficulty an endless queue picked it for. */
  endlessTier?: EndlessTier;
}
/** How a queued song's clip is doing: ready to play, being fetched, failed to load, or no other source was found. */
/** "partial" is what could be found when a provider did not answer. */
export type PartySeriesStatus = "loading" | "ready" | "partial";
export type PartyClipStatus = "ready" | "fetching" | "failed" | "noSource";
export type PartyClipProvider = "local" | "anisongdb" | "animethemes";
/** A song's title card scan. Boxes stay in force while a new scan waits or runs. */
export interface PartySongCensor {
  status: "queued" | "scanning" | "ready" | "failed";
  key: string;
  boxes: PartyCensorBox[];
  /** When the boxes were found, in epoch milliseconds; null before a first scan. */
  scannedAt: number | null;
  error: string | null;
  /** The host asked for this scan, so it runs even with automatic scans off. */
  manual?: boolean;
}
export const CENSOR_MODELS = ["haiku", "sonnet", "opus"] as const;
export interface PartyCensorSettings {
  auto: boolean;
  /** Blur strength, 10 to 100. */
  blur: number;
  model: (typeof CENSOR_MODELS)[number];
  /** Automatic scans only take shows this well known. */
  levels: ScanLevel[];
}
export const DEFAULT_CENSOR_SETTINGS: PartyCensorSettings = { auto: false, blur: 50, model: "sonnet", levels: DEFAULT_SCAN_LEVELS };
const CENSOR_BLUR_MIN = 10;
const CENSOR_BLUR_MAX = 100;

export function parseCensorSettings(raw: unknown): PartyCensorSettings | { error: string } {
  if (typeof raw !== "object" || raw === null) return { error: "settings must be an object" };
  const { auto, blur, model, levels: rawLevels } = raw as Record<string, unknown>;
  if (typeof auto !== "boolean") return { error: "auto must be a boolean" };
  if (typeof blur !== "number" || !Number.isFinite(blur)) return { error: "blur must be a number" };
  if (!CENSOR_MODELS.includes(model as PartyCensorSettings["model"])) return { error: `model must be one of ${CENSOR_MODELS.join(", ")}` };
  const levels = parseScanLevels(rawLevels);
  if (!levels) return { error: `levels must be a list of ${SCAN_LEVELS.join(", ")}` };
  return { auto, blur: Math.round(clamp(blur, CENSOR_BLUR_MIN, CENSOR_BLUR_MAX)), model: model as PartyCensorSettings["model"], levels };
}

export interface PartyPosition {
  token: string;
  currentTime: number;
  duration: number | null;
  playing: boolean;
  blocked: boolean;
  // Seconds played since the song's own start position; lightning rounds
  // time their reveal and advance from it.
  elapsed: number;
  /** The clip played to its end; the store may then move the game on. */
  ended?: boolean;
  /** The clip could not be loaded or decoded. */
  failed?: boolean;
  /** The part being played, in clip seconds, when it is not the whole song. */
  part?: { start: number; end: number };
}
export interface PartyGameState {
  version: number;
  queue: PartyQueueItem[];
  // By queue item token; a song with no entry is fine.
  clipStatus: Record<string, PartyClipStatus>;
  // By queue item token; a song with no entry has not been looked at.
  censor: Record<string, PartySongCensor>;
  censorSettings: PartyCensorSettings;
  index: number;
  /** Which question of a video is being scored, from 1. Always 1 on a song. */
  round: number;
  phase: PartyPhase;
  playing: boolean;
  startAt: number;
  seekTo: number | null;
  seekSeq: number;
  skipSeq: number;
  /** Goes up when the host asks the display for a picture of itself. */
  shotSeq: number;
  position: PartyPosition | null;
  startFraction: number;
  /** Seconds of this song to play, from a random point; null plays it to its end. */
  partSeconds: number | null;
  effects: PartyEffects;
  /** Seconds into the song that "Clear over" counts from. */
  clearFrom: number;
  /** This song's own bubble look, used while bubbles are random. */
  bubbleLook: PartyBubbles | null;
  nextEffects: PartyEffects | null;
  // Anchored effects: every song starts with these unless it, or nextEffects, has its own.
  keptEffects: PartyEffects | null;
  typedContext?: TypedContext;
  // The openings and endings of the song with this token; null until looked up.
  themeHistory: { token: string; shows: PartyHistoryShow[]; parents: string[] } | null;
  /** Per AniList id: how far looking up the openings and endings of that show and its series has got. */
  seriesStatus: Record<number, PartySeriesStatus>;
  lightning: PartyLightning | null;
  live: PartyLive | null;
  choices: PartyChoices | null;
  /** The question last asked, which the multiple choice switch asks again. */
  choiceCategory: ChoiceCategory;
  /** The wrong options are still being written. */
  choicesLoading: boolean;
  // Each phone player's answer (player id to option index, or the number entered) for the current song.
  choicePicks: Record<number, number>;
  stake: PartyStake | null;
  revealedAtElapsed: number | null;
  timer: PartyTimer | null;
  scoreboard: PartyScoreboard;
  nextPlayerId: number;
  banner: PartyBanner | null;
  music: PartyMusic;
  songVolume: number;
  // The display's corner chip with the player join address.
  joinInfoVisible: boolean;
  rules: string;
  ruleColors: RuleColor[];
  buzzerEnabled: boolean;
  /** Until when each player who just answered has to wait to buzz again, on a video or with a timed buzzer lock. */
  buzzCooldowns: Record<number, number>;
  lockAll: boolean;
  manualLocks: Record<number, boolean>;
  /** Players the host locked until the host unlocks them, whatever song is on. */
  heldLocks: number[];
  /** Who got this song right from a buzz; with a song-long lock they are done too. */
  /** Seconds of the song each player had heard when they buzzed. */
  buzzedAt: Record<number, number>;
  buzzedRight: number[];
  skipGrants: number[];
  /** AMQ mode: phones type their answers instead of buzzing. */
  typingEnabled: boolean;
  /** By player id, for the current song. */
  typed: Record<number, TypedAnswer>;
  /** Players who pressed Submit and have not changed anything since. */
  typedReady: number[];
  points: PartyPoints;
  endless: PartyEndless | null;
  revealFields: PartyRevealFields;
  autoAdvance: boolean;
  /** The display keeps the scoreboard, and the rules on it, back until the answer is out. */
  scoresOnReveal: boolean;
  /** The display lists the show's openings and endings. Only after the reveal, until the next song. */
  showList: boolean;
  /** How far down the host has scrolled that list: a row's index, plus how far into it. */
  showListLine: number;
  /** Phones may vote to skip a song. Votes cast before the reveal wait for it. */
  voteSkip: boolean;
  /** Player ids asking to skip the current song. */
  skipVotes: number[];
  /** The vote passed: the song is playing its last seconds, and the next one follows whatever auto-next says. */
  skipping: boolean;
  options: PartyOptions;
  displayTheme: PartyDisplayTheme;
  buzz: PartyBuzz;
  // Who scored each song, by queue item token (feature 90c).
  awards: Record<string, number[]>;
  // By queue item token, then player id. Points stay with each mark, so taking one back returns exactly that.
  marks: Record<string, Record<number, PartyMarks>>;
  // Net points per player id on the current song only (feature 91a).
  roundPoints: Record<number, number>;
  summaryVisible: boolean;
  /** Set while the looting box is open; the game underneath stays paused. */
  loot: PartyLootStatus | null;
  /** Set from drawing the teams until everyone has their points. */
  teamEvent: PartyTeamEvent | null;
  /** What has been played and scored since the server started; the views carry only its size. */
  session: PartySession;
}
/** A player over every saved game. */
export interface PartyAllTimeScore {
  sessions: number;
  points: number;
}
/** What the saved games add to the results, worked out by the store when a game ends. */
export interface PartyAllTime {
  /** By player id; only players with an earlier game. */
  scores: Record<number, PartyAllTimeScore>;
  stats: PartyFunStat[];
}
export interface PartySummary {
  standings: { id: number; rank: number; name: string; score: number; allTime?: PartyAllTimeScore }[];
  stats: PartyFunStat[];
  /** Songs played since the scores were last reset. */
  played: number;
}
export type PartyScoreCommand =
  | { type: "score"; op: "add"; name: string }
  | { type: "score"; op: "rename"; id: number; name: string }
  | { type: "score"; op: "remove"; id: number }
  | { type: "score"; op: "adjust"; id: number; delta: number }
  | { type: "score"; op: "set"; id: number; score: number }
  | { type: "score"; op: "mark"; id: number; mark: Exclude<PartyMark, "own">; on: boolean }
  | { type: "score"; op: "reset" }
  | { type: "score"; op: "show"; visible: boolean }
  | { type: "score"; op: "teamAdd"; name: string }
  | { type: "score"; op: "teamRemove"; id: number }
  | { type: "score"; op: "teamRename"; id: number; name: string }
  | { type: "score"; op: "assign"; id: number; teamId: number | null };
/** Where an append into a running game lands: right after the current song, or at the bottom. */
export type PartyAddPosition = "next" | "end";

export type PartyCommand =
  | { type: "load"; cardIds: number[]; shuffle?: boolean; downloadedOnly?: boolean; append?: boolean; position?: PartyAddPosition }
  | { type: "queueRemove"; index: number }
  | { type: "queueMove"; from: number; to: number }
  | { type: "queueEffects"; index: number; effects: PartyEffects | null }
  | { type: "play" }
  | { type: "pause" }
  | { type: "seek"; seconds: number; skip?: boolean }
  | { type: "next" }
  | { type: "previous" }
  | { type: "reveal" }
  | { type: "newRound" }
  | { type: "clear" }
  | { type: "jump"; index: number }
  // With effects kept for every song, a change to the current or next song lasts too, unless `once`.
  | { type: "effects"; target: "current" | "next"; effects: PartyEffects | null; once?: boolean }
  | { type: "effectsKeep"; effects: PartyEffects | null }
  | { type: "lightning"; config: PartyLightning | null }
  | { type: "live"; config: { mode: PartyLive["mode"]; guessSeconds: number } | null }
  | { type: "choices"; enabled: boolean; category?: ChoiceCategory }
  | { type: "stake"; config: PartyStake | null }
  | { type: "endless"; config: PartyEndless | null; filters?: string }
  | { type: "revealFields"; fields: PartyRevealFields }
  | { type: "autoAdvance"; enabled: boolean }
  | { type: "scoresOnReveal"; enabled: boolean }
  | { type: "voteSkip"; enabled: boolean }
  | { type: "loadHistory"; token: string }
  | { type: "showList"; enabled: boolean }
  // The token keeps a late scroll off the next song's list.
  | { type: "showListScroll"; token: string; line: number }
  | { type: "options"; options: PartyOptions }
  // Changes the look this song rolled; the next song rolls its own.
  | { type: "bubbleLook"; bubbles: PartyBubbles }
  | { type: "displayTheme"; theme: PartyDisplayTheme }
  | { type: "censorSettings"; settings: PartyCensorSettings }
  | { type: "censorScan"; index: number }
  // Without a box number, every box goes.
  | { type: "censorRemove"; index: number; box?: number }
  | { type: "queueReroll"; index: number }
  | { type: "queueShuffle" }
  | { type: "queueClear" }
  | { type: "endlessDownloaded"; enabled: boolean }
  | { type: "queueRetry"; index: number }
  | { type: "queueSwapSource"; index: number }
  | { type: "changeSource" }
  | { type: "timer"; seconds: number; autoReveal: boolean }
  | { type: "timerStop" }
  | PartyScoreCommand
  | { type: "banner"; text: string | null }
  | { type: "music"; enabled: boolean; volume: number }
  | { type: "songVolume"; volume: number }
  | { type: "joinInfo"; visible: boolean }
  | { type: "rules"; text: string; colors?: RuleColor[] }
  | { type: "buzzer"; enabled: boolean }
  | { type: "buzzLock"; id?: number; hold?: boolean }
  | { type: "skipGrant"; id: number; enabled: boolean }
  | { type: "buzzReset"; id?: number }
  | { type: "typing"; enabled: boolean }
  | { type: "points"; points: PartyPoints }
  | { type: "summary"; visible: boolean }
  // Ends it early (or calls it off before it starts), or moves its closing screens on.
  | { type: "teamEvent"; op: "end" | "continue" };
/**
 * Commands only the server itself issues, on a phone's behalf. parsePartyCommand
 * never produces them, so the host command route cannot forge a phone join.
 */
export type PartyInternalCommand =
  | { type: "playerJoin"; name: string; claimId: number | null }
  | { type: "playerConnection"; id: number; connected: boolean }
  | { type: "buzz"; playerId: number; heard?: number }
  | { type: "cooldownOver"; now: number }
  | { type: "choicePick"; playerId: number; pick: number }
  // The song's number as the phone showed it, so a late answer never lands on the next song.
  | { type: "typedAnswer"; playerId: number; song: number; answer: TypedAnswer; ready: boolean }
  | { type: "playerSkip"; playerId: number; song: number }
  | { type: "skipVote"; playerId: number; song: number; on: boolean }
  | { type: "loot"; status: PartyLootStatus | null }
  | { type: "lootQuiz" }
  | { type: "teamEventOpen"; label: string; perTeam: number; wanted: number; teams: TeamDraw }
  | { type: "teamEventTeams"; teams: TeamDraw }
  | { type: "teamEventSongs"; label: string; found: number; ready: boolean; error: string | null }
  | { type: "teamName"; playerId: number; name: string }
  | { type: "teamNamingOver" }
  | { type: "teamEventBegin" }
  // The options asked for are written; null when there were none to be had.
  | { type: "choicesReady"; choices: PartyChoices | null }
  // The store found another clip for a queued song (retry, or a switched provider).
  | { type: "queueClip"; index: number }
  // The host fixed a card's title, slot or artist; queued copies follow.
  | { type: "cardEdited"; cardId: number; songTitle: string; themeSlot: string; artistName: string };
export interface PartyJoinInfo {
  urls: string[];
}

/** Sent to the display: never a path, URL, card id, or answer before reveal. */
export interface PartyDisplayState {
  version: number;
  phase: PartyPhase;
  item: { token: string; kind: "video" | "audio"; number: number; total: number; round: number } | null;
  /** The next songs' tokens, so the display can buffer them ahead. */
  upcoming: string[];
  playing: boolean;
  startAt: number;
  seekTo: number | null;
  seekSeq: number;
  skipSeq: number;
  /** Goes up when the host asks the display for a picture of itself. */
  shotSeq: number;
  startFraction: number;
  /** Seconds of this song to play, from a random point; null plays it to its end. */
  partSeconds: number | null;
  effects: PartyEffects;
  lightning: { mode: PartyLightningMode; guessSeconds: number; offset: number; hints: PartyHints } | null;
  /** The question; no options means it is answered with a number on the phones. Hidden once the answer is revealed. */
  choices: { question: string; options: string[] } | null;
  /** Where the current clip shows its own title; null once the answer is out. */
  censor: { blur: number; boxes: Omit<PartyCensorBox, "kind">[] } | null;
  stake: { multiplier: number; risk: boolean; player: string | null } | null;
  timer: PartyTimer | null;
  scoreboard: PartyScoreRow[] | null;
  skipVote: PartySkipVote | null;
  banner: PartyBanner | null;
  music: PartyMusic;
  songVolume: number;
  theme: PartyDisplayTheme;
  answer: PartyAnswer | null;
  /** Set with the answer when its opening or ending number leaves something out. */
  themeNote: PartyThemeNote | null;
  /** Who looted the song; null until the reveal. */
  lootOwner: string | null;
  songArtistColors: boolean;
  snow: boolean;
  rulesSize: number;
  textShadow: number;
  clearFrom: number;
  bubbles: PartyBubbles;
  /** Other places the revealed song was used, e.g. as a later opening of the same show. */
  alsoUsed: PartyHistoryShow[];
  /** The show's openings and endings, and the row the host has scrolled to; only once revealed. */
  showList: { shows: PartyHistoryShow[]; line: number } | null;
  /** Set while the looting box covers the screen. */
  loot: PartyLootPhase | null;
  teamEvent: TeamEventView | null;
  join: PartyJoinInfo | null;
  rules: string | null;
  ruleColors: RuleColor[];
  buzz: { answering: string | null; waiting: string[] };
  roundPoints: PartyRoundPoint[];
  summary: PartySummary | null;
}
/** What a phone shows after the reveal. */
export interface PartyPhoneAnswer {
  anime: string;
  animeRomaji: string;
  song: string;
  artist: string;
  slot: string;
  facts: PartyAnswerFacts;
}
/** Sent to a joined phone: never an answer, clip token, or card id. */
export interface PartyPlayerState {
  version: number;
  me: { id: number; name: string; score: number } | null;
  phase: PartyPhase;
  /** Set while the looting box is on the phones. */
  loot: PartyLootPhase | null;
  /** Times are what is left, since a phone's clock can be off. */
  teamEvent: (TeamEventView & { teamId: number | null; drawMs: number; namingMs: number | null }) | null;
  /** `video` is the title of a YouTube video, whose answers are on the screen. */
  song: { number: number; total: number; video: string | null } | null;
  /** The vote to skip this song; null while there is none to take part in. */
  skipVote: { direct?: boolean; voted: boolean; votes: number; needed: number } | null;
  /** What this player gained or lost on this song, and for what; null before either. */
  earned: Pick<PartyRoundPoint, "points" | "marks"> | null;
  /** Multiple choice for this phone; the right one is named only after the reveal. */
  choices: { question: string; options: string[]; guess: NumberGuess | null; picked: number | null; correct: number | null; right: boolean | null;
    /** How a year or score guess scored, only once revealed. */
    result: NumberResult["kind"] | null;
    /** What a year or score guess can earn this player. */
    scoring: NumberPoints | null;
  } | null;
  /** AMQ mode; null when it is off or a multiple choice question has the phones. */
  typing: {
    /** The boxes to fill in, with what each is worth to this player. */
    fields: { id: TypedField; points: number }[];
    /** The kinds of song this game can play, for the opening / ending / insert box. */
    slotTypes: ThemeType[];
    saved: TypedAnswer | null;
    ready: boolean;
    /** The points each box got, only once revealed. */
    results: PartyMarks | null;
  } | null;
  buzzer: {
    enabled: boolean;
    canBuzz: boolean;
    answering: string | null;
    answeringIsMe: boolean;
    /** Place in line behind the player answering; 1 is next. */
    place: number | null;
    lockedOut: boolean;
    lockReason: "host" | "right" | "wrong" | null;
    /** Milliseconds until they may buzz again after answering; 0 when they need not wait. */
    cooldownMs: number;
    winner: string | null;
  };
  // Only once revealed, when the display already shows it.
  answer: PartyPhoneAnswer | null;
  themeNote: PartyThemeNote | null;
  /** Who looted the song; null until the reveal. */
  lootOwner: string | null;
  /** The show's openings and endings, only once revealed; null when there is no list. */
  themeHistory: PartyHistoryShow[] | null;
  /** Songs already behind the game, newest first. */
  log: { number: number; anime: string; song: string; artist: string; scored: boolean; scorers: PartySongScorer[] }[];
  /** Set once the host has ended the game; `place` is null when nobody has a point. */
  over: { place: number | null; of: number; score: number; team: string | null } | null;
}
export interface PartyHostState {
  version: number;
  phase: PartyPhase;
  index: number;
  round: number;
  playing: boolean;
  queue: {
    cardId: number;
    artistId: number | null;
    kind: "video" | "audio";
    origin: "local" | "stream";
    manual?: boolean;
    effects: PartyEffects | null;
    effectsFrom: "host" | "auto" | null;
    status: PartyClipStatus | null;
    /** The openings and endings lookup; null until requested. */
    history: PartySeriesStatus | null;
    censor: PartySongCensor | null;
    provider: PartyClipProvider;
    canSwap: boolean;
    aniListId: number | null;
    video: boolean;
    lootOwner: string | null;
    /** The special round it is played in, if any. */
    specialRound: "loot" | "team" | null;
    answer: PartyAnswer;
  }[];
  position: PartyPosition | null;
  effects: PartyEffects;
  /** How bubbles look on this song. */
  bubbles: PartyBubbles;
  nextEffects: PartyEffects | null;
  keptEffects: PartyEffects | null;
  /** The current song's show and its other seasons; null while being looked up. */
  themeHistory: PartyHistoryShow[] | null;
  themeNote: PartyThemeNote | null;
  lightning: PartyLightning | null;
  live: PartyLive | null;
  choices: PartyChoices | null;
  choiceCategory: ChoiceCategory;
  choicesLoading: boolean;
  choicePicks: Record<number, number>;
  stake: PartyStake | null;
  timer: PartyTimer | null;
  scoreboard: PartyScoreboard;
  banner: PartyBanner | null;
  music: PartyMusic;
  songVolume: number;
  joinInfoVisible: boolean;
  rules: string;
  ruleColors: RuleColor[];
  buzzerEnabled: boolean;
  typingEnabled: boolean;
  typed: Record<number, TypedAnswer>;
  /** Players who pressed Submit and have not changed anything since. */
  typedReady: number[];
  points: PartyPoints;
  /** What marking each player right for the open question gives, before any stake. */
  choiceWorth: Record<number, number>;
  /** The current song's marks, by player id. */
  marks: Record<number, PartyMarks>;
  endless: PartyEndless | null;
  revealFields: PartyRevealFields;
  autoAdvance: boolean;
  /** The display keeps the scoreboard, and the rules on it, back until the answer is out. */
  scoresOnReveal: boolean;
  showList: boolean;
  showListLine: number;
  voteSkip: boolean;
  skipVote: PartySkipVote | null;
  options: PartyOptions;
  displayTheme: PartyDisplayTheme;
  censorSettings: PartyCensorSettings;
  buzz: PartyBuzz;
  /** Players waiting to buzz again after answering. */
  coolingDown: number[];
  buzzLocks: number[];
  /** The ones in `buzzLocks` that last until the host unlocks them. */
  buzzHolds: number[];
  buzzedRight: number[];
  skipGrants: number[];
  roundPoints: PartyRoundPoint[];
  summaryVisible: boolean;
  loot: PartyLootStatus | null;
  teamEvent: (TeamEventView & { error: string | null; marks: Record<number, PartyMarks> }) | null;
  /** Songs in the session log, for the export. */
  sessionSongs: number;
  /** Names the current clip, for the host's own copy of the video. */
  currentToken: string | null;
}

export const PARTY_LOAD_MAX = 2000;
/** How many songs past the current one the server caches and the display buffers. */
export const PARTY_LOOKAHEAD = 2;
/** How many songs past the current one are fetched to disk and scanned for title cards. */
export const PARTY_READY_AHEAD = 3;
export const PLAYER_LIMIT = 20;
const SCORE_LIMIT = 99_999;
export const PLAYER_NAME_MAX = 24;
const BANNER_MAX = 60;
export const DEFAULT_MUSIC: PartyMusic = { enabled: false, volume: 0.4 };

export const NO_EFFECTS: PartyEffects = {
  blur: 0,
  pixelate: 0,
  decay: false,
  decaySeconds: 20,
  muted: false,
  picture: "video",
};
const PICTURES: readonly PartyPicture[] = ["video", "bubbles", "music"];
// Blur is in pixels on a 1080-line screen, scaled to the display; pixelate is the block size as drawn.
// The client keeps matching values in app/utils/partyEffectOptions.ts.
export const BLUR_MAX = 100;
const PIXELATE_MIN = 4;
export const PIXELATE_MAX = 96;
const FULL_EFFECTS = { blur: BLUR_MAX, pixelate: PIXELATE_MAX };
const DECAY_MIN_S = 5;
const DECAY_MAX_S = 120;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const DEFAULT_LIGHTNING: PartyLightning = { mode: "regular", guessSeconds: 12, revealSeconds: 5 };

export function parsePartyLightning(raw: unknown): PartyLightning | { error: string } {
  if (typeof raw !== "object" || raw === null) return { error: "config must be an object" };
  const { mode, guessSeconds, revealSeconds } = raw as Record<string, unknown>;
  if (!LIGHTNING_MODES.includes(mode as PartyLightningMode)) return { error: `mode must be one of ${LIGHTNING_MODES.join(", ")}` };
  const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
  if (!isNumber(guessSeconds) || !isNumber(revealSeconds)) return { error: "guessSeconds and revealSeconds must be numbers" };
  return {
    mode: mode as PartyLightningMode,
    guessSeconds: Math.round(clamp(guessSeconds, 5, 60)),
    revealSeconds: Math.round(clamp(revealSeconds, 3, 30)),
  };
}

/** Numbers are clamped into range; a wrong type or an unknown picture is an error. */
export function parsePartyEffects(raw: unknown): PartyEffects | { error: string } {
  if (typeof raw !== "object" || raw === null) return { error: "effects must be an object" };
  const { blur, pixelate, decay, decaySeconds, muted, picture, random } = raw as Record<string, unknown>;
  const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
  if (!isNumber(blur) || !isNumber(pixelate) || !isNumber(decaySeconds)) {
    return { error: "blur, pixelate, and decaySeconds must be numbers" };
  }
  if (typeof decay !== "boolean" || typeof muted !== "boolean") return { error: "decay and muted must be booleans" };
  if (!PICTURES.includes(picture as PartyPicture)) return { error: "picture must be 'video', 'bubbles', or 'music'" };
  return oneEffect({
    blur: Math.round(clamp(blur, 0, BLUR_MAX)),
    pixelate: pixelate <= 0 ? 0 : Math.round(clamp(pixelate, PIXELATE_MIN, PIXELATE_MAX)),
    decay,
    decaySeconds: Math.round(clamp(decaySeconds, DECAY_MIN_S, DECAY_MAX_S)),
    muted,
    picture: picture as PartyPicture,
    ...(random === true ? { random: true } : {}),
  });
}

const MAX_LIST_LINE = 10_000;

// Effects and lightning are how the host wants to play, so
// they outlive any one game.
export function initialPartyState(
  version = 0,
  effects: PartyEffects = NO_EFFECTS,
  lightning: PartyLightning | null = null,
  kept: Pick<PartyGameState, "scoreboard" | "nextPlayerId" | "music" | "songVolume" | "joinInfoVisible" | "rules" | "ruleColors" | "buzzerEnabled" | "typingEnabled" | "points" | "endless" | "revealFields" | "autoAdvance" | "scoresOnReveal" | "voteSkip" | "options" | "displayTheme" | "censorSettings" | "skipSeq" | "shotSeq" | "keptEffects" | "choiceCategory" | "session" | "heldLocks"> = {
    scoreboard: { players: [], teams: [], nextTeamId: 1, visible: false },
    nextPlayerId: 1,
    music: DEFAULT_MUSIC,
    songVolume: 1,
    joinInfoVisible: true,
    rules: "",
    ruleColors: [],
    buzzerEnabled: false,
    typingEnabled: false,
    points: DEFAULT_POINTS,
    endless: null,
    revealFields: ALL_REVEAL_FIELDS,
    autoAdvance: true,
    scoresOnReveal: false,
    voteSkip: false,
    options: DEFAULT_PARTY_OPTIONS,
    displayTheme: "neutral",
    censorSettings: DEFAULT_CENSOR_SETTINGS,
    skipSeq: 0,
    shotSeq: 0,
    keptEffects: null,
    choiceCategory: "title",
    session: EMPTY_SESSION,
    heldLocks: [],
  },
): PartyGameState {
  return {
    version,
    queue: [],
    clipStatus: {},
    censor: {},
    index: -1,
    round: 1,
    phase: "idle",
    playing: false,
    startAt: 0,
    seekTo: null,
    seekSeq: 0,
    skipSeq: kept.skipSeq,
    shotSeq: kept.shotSeq,
    position: null,
    startFraction: 0,
    partSeconds: null,
    effects,
    clearFrom: 0,
    bubbleLook: null,
    nextEffects: null,
    seriesStatus: {},
    lightning,
    live: null,
    choices: null,
    choicesLoading: false,
    choicePicks: {},
    stake: null,
    revealedAtElapsed: null,
    timer: null,
    banner: null,
    buzz: NO_BUZZ,
    buzzCooldowns: {},
    lockAll: false,
    manualLocks: {},
    buzzedRight: [],
    buzzedAt: {},
    skipGrants: [],
    awards: {},
    marks: {},
    typed: {},
    typedReady: [],
    themeHistory: null,
    typedContext: undefined,
    roundPoints: {},
    skipVotes: [],
    skipping: false,
    showList: false,
    showListLine: 0,
    summaryVisible: false,
    loot: null,
    teamEvent: null,
    ...kept,
  };
}

type ClipCard = Pick<CardWithDetails, "localVideoPath" | "localAudioPath" | "animethemesVideoUrl" | "animethemesAudioUrl">;

// Same preference Study uses: a local file beats a stream, and video beats
// audio unless Playback mode is Audio only. A local path whose file is gone
// (or outside the library) is passed over, so a stale path falls back to the
// stream instead of a clip that 404s mid-game.
export function listPartyClips(
  card: ClipCard,
  settings: { clipSource: ClipSource; playbackMode: "auto" | "audioOnly"; downloadedOnly?: boolean; offlineMode?: boolean },
  localFileUsable: (path: string) => boolean = () => true,
): PartyClip[] {
  const remote = (url: string | null) =>
    url && !settings.downloadedOnly && isClipUrlAllowed(url, settings.clipSource) ? url : null;
  const local = (path: string | null) => (path && localFileUsable(path) ? path : null);
  const candidates: [PartyClip["kind"], PartyClipSource | null][] = [
    ["video", local(card.localVideoPath) ? { type: "local", path: card.localVideoPath! } : null],
    ["video", remote(card.animethemesVideoUrl) ? { type: "remote", url: card.animethemesVideoUrl! } : null],
    ["audio", local(card.localAudioPath) ? { type: "local", path: card.localAudioPath! } : null],
    ["audio", remote(card.animethemesAudioUrl) ? { type: "remote", url: card.animethemesAudioUrl! } : null],
  ];
  const clips: PartyClip[] = [];
  for (const [kind, source] of candidates) {
    if (!source || (kind === "video" && settings.playbackMode === "audioOnly")) continue;
    clips.push({ kind, source });
  }
  return settings.offlineMode ? clips.sort((first, second) => Number(first.source.type === "remote") - Number(second.source.type === "remote")) : clips;
}

export function pickPartyClip(
  card: ClipCard,
  settings: { clipSource: ClipSource; playbackMode: "auto" | "audioOnly"; downloadedOnly?: boolean; offlineMode?: boolean },
  localFileUsable: (path: string) => boolean = () => true,
): PartyClip | null {
  return listPartyClips(card, settings, localFileUsable)[0] ?? null;
}

const sameClip = (a: PartyClip, b: PartyClip) =>
  a.kind === b.kind && a.source.type === b.source.type
  && (a.source.type === "local" ? a.source.path === (b.source as { path: string }).path : a.source.url === (b.source as { url: string }).url);

/** The clip after the current one in the card's preference order, wrapping round; null when there is no other. */
export function nextPartyClip(clips: PartyClip[], current: PartyClip): PartyClip | null {
  if (clips.length < 2) return null;
  const at = clips.findIndex((clip) => sameClip(clip, current));
  return clips[(at + 1) % clips.length] ?? null;
}

export function toQueueItem(
  card: CardWithDetails,
  clip: PartyClip,
  token: string,
  details: PartyAnimeDetails = EMPTY_DETAILS,
): PartyQueueItem {
  return {
    token,
    cardId: card.id,
    artistId: card.artistId,
    aniListId: card.animeAniListId,
    clip,
    details,
    answer: {
      animeTitleEnglish: card.animeTitleEnglish,
      animeTitleRomaji: card.animeTitleRomaji,
      animeTitleNative: card.animeTitleNative,
      songTitle: card.songTitle,
      artistName: card.artistName,
      themeSlot: card.themeSlot,
      coverImageUrl: card.animeCoverImageUrl,
      facts: partyAnswerFacts(details, card.animeStudios),
    },
  };
}

export function parsePartyCommand(body: unknown): PartyCommand | { error: string } {
  if (typeof body !== "object" || body === null) return { error: "A command object is required" };
  const { type } = body as { type?: unknown };
  switch (type) {
    case "play":
    case "pause":
    case "next":
    case "previous":
    case "reveal":
    case "newRound":
    case "clear":
      return { type };
    case "skipGrant": {
      const { id, enabled } = body as { id?: unknown; enabled?: unknown };
      return Number.isSafeInteger(id) && typeof enabled === "boolean" ? { type, id: id as number, enabled } : { error: "Expected player id and enabled" };
    }
    case "buzzLock":
    case "buzzReset": {
      const { id, hold } = body as { id?: unknown; hold?: unknown };
      if (hold !== undefined && (type !== "buzzLock" || typeof hold !== "boolean" || id === undefined)) return { error: "hold needs a player id and a boolean" };
      if (id === undefined) return { type };
      if (!Number.isSafeInteger(id)) return { error: "id must be a player id" };
      return type === "buzzLock" && hold ? { type, id: id as number, hold } : { type, id: id as number };
    }
    case "jump": {
      const { index } = body as { index?: unknown };
      if (!Number.isInteger(index) || (index as number) < 0) return { error: "index must be a whole number of 0 or more" };
      return { type, index: index as number };
    }
    case "lightning": {
      const { config } = body as { config?: unknown };
      if (config === null) return { type, config: null };
      const parsed = parsePartyLightning(config);
      return "error" in parsed ? parsed : { type, config: parsed };
    }
    case "live": {
      const { config } = body as { config?: unknown };
      if (config === null) return { type, config: null };
      const { mode, guessSeconds } = (config ?? {}) as { mode?: unknown; guessSeconds?: unknown };
      if (!LIGHTNING_MODES.includes(mode as PartyLightningMode) || mode === "regular") return { error: "mode must be a lightning hint mode" };
      if (typeof guessSeconds !== "number" || !Number.isFinite(guessSeconds)) return { error: "guessSeconds must be a number" };
      return { type, config: { mode: mode as PartyLive["mode"], guessSeconds: Math.round(clamp(guessSeconds, 5, 60)) } };
    }
    case "stake": {
      const { config } = body as { config?: unknown };
      if (config === null) return { type, config: null };
      const { multiplier, risk, playerId } = (config ?? {}) as { multiplier?: unknown; risk?: unknown; playerId?: unknown };
      if (!Number.isInteger(multiplier) || (multiplier as number) < 2 || (multiplier as number) > 4) return { error: "multiplier must be 2, 3 or 4" };
      if (typeof risk !== "boolean") return { error: "risk must be a boolean" };
      if (playerId !== null && (!Number.isInteger(playerId) || (playerId as number) <= 0)) return { error: "playerId must be a player id or null" };
      return { type, config: { multiplier: multiplier as number, risk, playerId: playerId as number | null } };
    }
    case "choices": {
      const { enabled, category } = body as { enabled?: unknown; category?: unknown };
      if (typeof enabled !== "boolean") return { error: "enabled must be a boolean" };
      if (category === undefined) return { type, enabled };
      return isChoiceCategory(category) ? { type, enabled, category } : { error: "category is not one we can ask about" };
    }
    case "endless": {
      const { config, filters } = body as { config?: unknown; filters?: unknown };
      if (config === null) return { type, config: null };
      const { difficulties, downloadedOnly, outsideLibrary, scope, popularity } = (config ?? {}) as {
        difficulties?: unknown;
        downloadedOnly?: unknown;
        outsideLibrary?: unknown;
        popularity?: unknown;
        scope?: { type?: unknown; id?: unknown };
      };
      if (filters !== undefined && typeof filters !== "string") return { error: "filters must be a JSON string" };
      let parsedScope: PartyEndless["scope"] = { type: "all" };
      if (scope?.type === "created") {
        if (!Number.isInteger(scope.id) || (scope.id as number) <= 0) return { error: "scope.id must be a positive integer" };
        parsedScope = { type: "created", id: scope.id as number };
      } else if (scope !== undefined && scope.type !== "all") {
        return { error: "scope.type must be 'all' or 'created'" };
      }
      const parsed = parseDifficulties(difficulties, outsideLibrary === true);
      if ("error" in parsed) return parsed;
      if (typeof downloadedOnly !== "boolean") return { error: "downloadedOnly must be a boolean" };
      if (outsideLibrary !== undefined && typeof outsideLibrary !== "boolean") return { error: "outsideLibrary must be a boolean" };
      const parsedPopularity = parseSongPopularity(popularity);
      if (!parsedPopularity) return { error: "popularity must be any, liked or favorites" };
      return { type, config: { difficulties: parsed.difficulties, downloadedOnly, popularity: parsedPopularity, outsideLibrary: outsideLibrary === true, scope: parsedScope, filtered: Boolean(filters) }, ...(filters ? { filters } : {}) };
    }
    case "revealFields": {
      const { fields } = body as { fields?: Record<string, unknown> };
      const keys = ["anime", "artist", "song", "slot"] as const;
      if (!fields || !keys.every((key) => typeof fields[key] === "boolean")) return { error: "fields needs anime, artist, song and slot booleans" };
      return { type, fields: { anime: fields.anime as boolean, artist: fields.artist as boolean, song: fields.song as boolean, slot: fields.slot as boolean } };
    }
    case "timer": {
      const { seconds, autoReveal } = body as { seconds?: unknown; autoReveal?: unknown };
      if (!Number.isInteger(seconds) || (seconds as number) < 3 || (seconds as number) > 120) {
        return { error: "seconds must be a whole number from 3 to 120" };
      }
      if (typeof autoReveal !== "boolean") return { error: "autoReveal must be a boolean" };
      return { type, seconds: seconds as number, autoReveal };
    }
    case "timerStop":
      return { type };
    case "teamEvent": {
      const { op } = body as Record<string, unknown>;
      return op === "end" || op === "continue" ? { type: "teamEvent", op } : { error: "op must be 'end' or 'continue'" };
    }
    case "score":
      return parseScoreCommand(body as Record<string, unknown>);
    case "banner": {
      const { text } = body as { text?: unknown };
      if (text === null) return { type, text: null };
      const trimmed = typeof text === "string" ? text.trim() : "";
      if (!trimmed || trimmed.length > BANNER_MAX) return { error: `text must be 1-${BANNER_MAX} characters, or null` };
      return { type, text: trimmed };
    }
    case "rules": {
      const { text, colors } = body as { text?: unknown; colors?: unknown };
      if (typeof text !== "string" || text.length > RULES_MAX) return { error: `text must be a string of at most ${RULES_MAX} characters` };
      if (colors === undefined) return { type, text };
      if (!validColors(colors, text.length)) return { error: "Invalid rule colors" };
      return { type, text, colors: colors.map(({ start, end, color }) => ({ start, end, color })) };
    }
    case "joinInfo": {
      const { visible } = body as { visible?: unknown };
      return typeof visible === "boolean" ? { type, visible } : { error: "visible must be a boolean" };
    }
    case "buzzer": {
      const { enabled } = body as { enabled?: unknown };
      return typeof enabled === "boolean" ? { type, enabled } : { error: "enabled must be a boolean" };
    }
    case "typing": {
      const { enabled } = body as { enabled?: unknown };
      return typeof enabled === "boolean" ? { type, enabled } : { error: "enabled must be a boolean" };
    }
    case "points": {
      const points = parsePartyPoints((body as { points?: unknown }).points);
      return "error" in points ? points : { type, points };
    }
    case "summary": {
      const { visible } = body as { visible?: unknown };
      return typeof visible === "boolean" ? { type, visible } : { error: "visible must be a boolean" };
    }
    case "songVolume": {
      const { volume } = body as { volume?: unknown };
      if (typeof volume !== "number" || !Number.isFinite(volume)) return { error: "volume must be a number" };
      return { type, volume: clamp(volume, 0, 1) };
    }
    case "music": {
      const { enabled, volume } = body as { enabled?: unknown; volume?: unknown };
      if (typeof enabled !== "boolean") return { error: "enabled must be a boolean" };
      if (typeof volume !== "number" || !Number.isFinite(volume)) return { error: "volume must be a number" };
      return { type, enabled, volume: clamp(volume, 0, 1) };
    }
    case "effects": {
      const { target, effects, once } = body as { target?: unknown; effects?: unknown; once?: unknown };
      if (target !== "current" && target !== "next") return { error: "target must be 'current' or 'next'" };
      if (effects === null) return { type, target, effects: null };
      const parsed = parsePartyEffects(effects);
      return "error" in parsed ? parsed : { type, target, effects: parsed, ...(once === true ? { once } : {}) };
    }
    case "effectsKeep": {
      const { effects } = body as { effects?: unknown };
      if (effects === null) return { type, effects: null };
      const parsed = parsePartyEffects(effects);
      return "error" in parsed ? parsed : { type, effects: parsed };
    }
    case "seek": {
      const { seconds } = body as { seconds?: unknown };
      if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) {
        return { error: "seconds must be a number of 0 or more" };
      }
      const { skip } = body as { skip?: unknown };
      if (skip !== undefined && typeof skip !== "boolean") return { error: "skip must be a boolean" };
      return skip === true ? { type, seconds, skip } : { type, seconds };
    }
    case "load": {
      const { cardIds, shuffle, downloadedOnly, append, position } = body as {
        cardIds?: unknown;
        shuffle?: unknown;
        downloadedOnly?: unknown;
        append?: unknown;
        position?: unknown;
      };
      if (!Array.isArray(cardIds) || cardIds.length === 0 || cardIds.length > PARTY_LOAD_MAX) {
        return { error: `cardIds must hold 1-${PARTY_LOAD_MAX} card ids` };
      }
      if (!cardIds.every((id) => Number.isInteger(id) && id > 0)) return { error: "cardIds must be positive integers" };
      if (shuffle !== undefined && typeof shuffle !== "boolean") return { error: "shuffle must be a boolean" };
      if (downloadedOnly !== undefined && typeof downloadedOnly !== "boolean") return { error: "downloadedOnly must be a boolean" };
      if (append !== undefined && typeof append !== "boolean") return { error: "append must be a boolean" };
      if (position !== undefined && position !== "next" && position !== "end") return { error: "position must be next or end" };
      return {
        type,
        cardIds: [...new Set(cardIds as number[])],
        shuffle: shuffle === true,
        downloadedOnly: downloadedOnly === true,
        append: append === true,
        ...(position === "next" ? { position } : {}),
      };
    }
    case "scoresOnReveal":
    case "voteSkip":
    case "showList":
    case "autoAdvance": {
      const { enabled } = body as { enabled?: unknown };
      return typeof enabled === "boolean" ? { type, enabled } : { error: "enabled must be a boolean" };
    }
    case "loadHistory": {
      const { token } = body as { token?: unknown };
      return typeof token === "string" && token ? { type, token } : { error: "A song token is required" };
    }
    case "showListScroll": {
      const { token, line } = body as { token?: unknown; line?: unknown };
      if (typeof token !== "string") return { error: "token must be a string" };
      if (typeof line !== "number" || !Number.isFinite(line) || line < 0 || line > MAX_LIST_LINE) return { error: `line must be 0 to ${MAX_LIST_LINE}` };
      return { type, token, line };
    }
    case "displayTheme": {
      const { theme } = body as { theme?: unknown };
      return isDisplayTheme(theme)
        ? { type, theme }
        : { error: `theme must be one of ${DISPLAY_THEMES.join(", ")}` };
    }
    case "options": {
      const options = parsePartyOptions((body as { options?: unknown }).options);
      return "error" in options ? options : { type, options };
    }
    case "bubbleLook": {
      const bubbles = parseBubbles((body as { bubbles?: unknown }).bubbles);
      return "error" in bubbles ? bubbles : { type, bubbles };
    }
    case "censorSettings": {
      const settings = parseCensorSettings((body as { settings?: unknown }).settings);
      return "error" in settings ? settings : { type, settings };
    }
    case "censorRemove": {
      const { index, box } = body as { index?: unknown; box?: unknown };
      const isIndex = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
      if (!isIndex(index) || (box !== undefined && !isIndex(box))) return { error: "index and box must be whole numbers of 0 or more" };
      return { type, index, ...(box !== undefined ? { box } : {}) };
    }
    case "changeSource":
    case "endlessDownloaded": {
      const { enabled } = body as { enabled?: unknown };
      return typeof enabled === "boolean" ? { type, enabled } : { error: "enabled must be a boolean" };
    }
    case "queueShuffle":
    case "queueClear":
      return { type };
    case "censorScan":
    case "queueRetry":
    case "queueSwapSource":
    case "queueReroll": {
      const { index } = body as { index?: unknown };
      return Number.isInteger(index) && (index as number) >= 0 ? { type, index: index as number } : { error: "index must be a whole number of 0 or more" };
    }
    case "queueRemove": {
      const { index } = body as { index?: unknown };
      return Number.isInteger(index) && (index as number) >= 0 ? { type, index: index as number } : { error: "index must be a whole number of 0 or more" };
    }
    case "queueEffects": {
      const { index, effects } = body as { index?: unknown; effects?: unknown };
      if (!Number.isInteger(index) || (index as number) < 0) return { error: "index must be a whole number of 0 or more" };
      if (effects === null) return { type, index: index as number, effects: null };
      const parsed = parsePartyEffects(effects);
      return "error" in parsed ? parsed : { type, index: index as number, effects: parsed };
    }
    case "queueMove": {
      const { from, to } = body as { from?: unknown; to?: unknown };
      const valid = (value: unknown) => Number.isInteger(value) && (value as number) >= 0;
      return valid(from) && valid(to) ? { type, from: from as number, to: to as number } : { error: "from and to must be whole numbers of 0 or more" };
    }
    default:
      return { error: "Unknown command" };
  }
}

export function parsePlayerName(raw: unknown): string | null {
  const name = typeof raw === "string" ? raw.trim() : "";
  return name && name.length <= PLAYER_NAME_MAX ? name : null;
}

function parseScoreCommand(body: Record<string, unknown>): PartyScoreCommand | { error: string } {
  const isId = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;
  switch (body.op) {
    case "add": {
      const name = parsePlayerName(body.name);
      return name ? { type: "score", op: "add", name } : { error: `name must be 1-${PLAYER_NAME_MAX} characters` };
    }
    case "rename": {
      const name = parsePlayerName(body.name);
      if (!isId(body.id)) return { error: "id must be a player id" };
      return name ? { type: "score", op: "rename", id: body.id, name } : { error: `name must be 1-${PLAYER_NAME_MAX} characters` };
    }
    case "remove":
      return isId(body.id) ? { type: "score", op: "remove", id: body.id } : { error: "id must be a player id" };
    case "adjust":
      if (!isId(body.id)) return { error: "id must be a player id" };
      if (!Number.isInteger(body.delta)) return { error: "delta must be a whole number" };
      return { type: "score", op: "adjust", id: body.id, delta: body.delta as number };
    case "set":
      if (!isId(body.id)) return { error: "id must be a player id" };
      if (!Number.isInteger(body.score) || Math.abs(body.score as number) > SCORE_LIMIT) return { error: `score must be a whole number up to ${SCORE_LIMIT}` };
      return { type: "score", op: "set", id: body.id, score: body.score as number };
    case "mark":
      if (!isId(body.id)) return { error: "id must be a player id" };
      if (!isPartyMark(body.mark)) return { error: "mark is not something a player can be marked for" };
      return typeof body.on === "boolean" ? { type: "score", op: "mark", id: body.id, mark: body.mark, on: body.on } : { error: "on must be a boolean" };
    case "reset":
      return { type: "score", op: "reset" };
    case "show":
      return typeof body.visible === "boolean" ? { type: "score", op: "show", visible: body.visible } : { error: "visible must be a boolean" };
    case "teamAdd": {
      const name = parsePlayerName(body.name);
      return name ? { type: "score", op: "teamAdd", name } : { error: `name must be 1-${PLAYER_NAME_MAX} characters` };
    }
    case "teamRename": {
      const name = parsePlayerName(body.name);
      if (!isId(body.id)) return { error: "id must be a team id" };
      return name ? { type: "score", op: "teamRename", id: body.id, name } : { error: `name must be 1-${PLAYER_NAME_MAX} characters` };
    }
    case "teamRemove":
      return isId(body.id) ? { type: "score", op: "teamRemove", id: body.id } : { error: "id must be a team id" };
    case "assign":
      if (!isId(body.id)) return { error: "id must be a player id" };
      if (body.teamId !== null && !isId(body.teamId)) return { error: "teamId must be a team id or null" };
      return { type: "score", op: "assign", id: body.id, teamId: body.teamId as number | null };
    default:
      return { error: "Unknown score op" };
  }
}

function applyScore(state: PartyGameState, command: PartyScoreCommand): PartyGameState {
  const { players } = state.scoreboard;
  // The event drew its teams, and its points are not in the scores yet.
  if (state.teamEvent && (command.op === "teamAdd" || command.op === "teamRemove" || command.op === "reset" || (command.op === "assign" && command.teamId === null))) return state;
  const withPlayers = (next: PartyPlayer[]) => ({ ...state, scoreboard: { ...state.scoreboard, players: next } });
  switch (command.op) {
    case "add":
      if (players.length >= PLAYER_LIMIT) return state;
      return {
        ...withPlayers([...players, { id: state.nextPlayerId, name: command.name, score: 0, phone: false, connected: false, teamId: null }]),
        nextPlayerId: state.nextPlayerId + 1,
      };
    case "rename":
      return players.some((p) => p.id === command.id)
        ? withPlayers(players.map((p) => (p.id === command.id ? { ...p, name: command.name } : p)))
        : state;
    case "remove": {
      if (!players.some((p) => p.id === command.id)) return state;
      const { [command.id]: _dropped, ...roundPoints } = state.roundPoints;
      const removed = { ...withPlayers(players.filter((p) => p.id !== command.id)), roundPoints };
      const buzz = { ...state.buzz, waiting: state.buzz.waiting.filter((id) => id !== command.id) };
      // Playback stays paused: the next in line answers, or the host decides what happens next.
      return { ...removed, buzz: buzz.playerId === command.id ? nextInLine(buzz) : buzz };
    }
    case "adjust": {
      if (!players.some((p) => p.id === command.id) || command.delta === 0) return state;
      if (state.teamEvent) return scoreTeam(state, command.id, null, command.delta);
      const adjusted = withPlayers(players.map((p) => (p.id === command.id ? { ...p, score: p.score + command.delta } : p)));
      // Points given between songs belong to no round.
      return currentPartyItem(state) ? countForSong(adjusted, command.id, command.delta) : adjusted;
    }
    case "set":
      // A correction, so it is not points for the song that happens to be on.
      return players.some((p) => p.id === command.id && p.score !== command.score)
        ? withPlayers(players.map((p) => (p.id === command.id ? { ...p, score: command.score } : p)))
        : state;
    case "mark":
      return setMark(state, command.id, command.mark, command.on);
    case "reset":
      return players.some((p) => p.score !== 0)
        ? { ...withPlayers(players.map((p) => ({ ...p, score: 0 }))), roundPoints: {}, marks: {}, session: startSessionGame(state.session) }
        : state;
    case "teamAdd": {
      const { teams } = state.scoreboard;
      if (teams.length >= TEAM_LIMIT || teams.some((t) => sameName(t.name, command.name))) return state;
      return { ...state, scoreboard: { ...state.scoreboard, teams: [...teams, { id: state.scoreboard.nextTeamId, name: command.name }], nextTeamId: state.scoreboard.nextTeamId + 1 } };
    }
    case "teamRename": {
      const { teams } = state.scoreboard;
      const target = teams.find((t) => t.id === command.id);
      if (!target || target.name === command.name || teams.some((t) => t !== target && sameName(t.name, command.name))) return state;
      return { ...state, scoreboard: { ...state.scoreboard, teams: teams.map((t) => (t === target ? { ...t, name: command.name } : t)) } };
    }
    case "teamRemove": {
      const { teams } = state.scoreboard;
      if (!teams.some((t) => t.id === command.id)) return state;
      const freed = players.map((p) => (p.teamId === command.id ? { ...p, teamId: null } : p));
      return { ...state, scoreboard: { ...state.scoreboard, teams: teams.filter((t) => t.id !== command.id), players: freed } };
    }
    case "assign": {
      const target = players.find((p) => p.id === command.id);
      if (!target || target.teamId === command.teamId) return state;
      if (command.teamId !== null && !state.scoreboard.teams.some((t) => t.id === command.teamId)) return state;
      return withPlayers(players.map((p) => (p.id === command.id ? { ...p, teamId: command.teamId } : p)));
    }
    case "show":
      return state.scoreboard.visible === command.visible ? state : { ...state, scoreboard: { ...state.scoreboard, visible: command.visible } };
  }
}

const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

export type JoinPlan = { claimId: number } | { add: true } | { error: "taken" | "full" | "invalid" };

/**
 * How a phone joining with this name lands on the scoreboard: it takes over a
 * host-added or disconnected player of the same name (keeping the score), is
 * refused a name a connected phone holds, and otherwise adds a player.
 */
export function planJoin(players: readonly PartyPlayer[], rawName: unknown): JoinPlan {
  const name = parsePlayerName(rawName);
  if (!name) return { error: "invalid" };
  const match = players.find((p) => sameName(p.name, name));
  if (match) return match.phone && match.connected ? { error: "taken" } : { claimId: match.id };
  return players.length >= PLAYER_LIMIT ? { error: "full" } : { add: true };
}

/** Whether player `id` may take this name: no other player may hold it. */
export function planRename(players: readonly PartyPlayer[], id: number, rawName: unknown): { name: string } | { error: "taken" | "invalid" } {
  const name = parsePlayerName(rawName);
  if (!name) return { error: "invalid" };
  return players.some((p) => p.id !== id && sameName(p.name, name)) ? { error: "taken" } : { name };
}

/** The first player waiting takes over the answer. */
function nextInLine(buzz: PartyBuzz): PartyBuzz {
  const [next = null, ...waiting] = buzz.waiting;
  return { ...buzz, playerId: next, waiting };
}

/** Seconds a player who answered sits out, or null when it is for the rest of the song. */
function rebuzzSeconds(state: PartyGameState): number | null {
  if (currentPartyItem(state)?.video) return state.points.other.cooldown;
  return state.options.buzzLock.mode === "time" ? state.options.buzzLock.seconds : null;
}

function manuallyLocked(state: PartyGameState, id: number): boolean {
  return state.heldLocks.includes(id) || (state.manualLocks[id] ?? state.lockAll);
}

/** Why a player is out of the running: for the rest of a song, or with a timed wait only until everyone in line has answered. */
function lockReason(state: PartyGameState, playerId: number): "host" | "right" | "wrong" | null {
  if (manuallyLocked(state, playerId)) return "host";
  const wholeSong = rebuzzSeconds(state) === null;
  if (wholeSong && state.buzzedRight.includes(playerId)) return "right";
  return state.buzz.lockedOut.includes(playerId) && (wholeSong || state.buzz.playerId !== null) ? "wrong" : null;
}

/** Whether this player may buzz in right now, to answer or to get in line behind someone answering. */
export function canBuzz(state: PartyGameState, playerId: number): boolean {
  return (
    state.loot === null &&
    (state.teamEvent === null || state.teamEvent.phase === "playing") &&
    !state.summaryVisible &&
    state.buzzerEnabled &&
    state.choices === null &&
    !state.choicesLoading &&
    state.phase === "guessing" &&
    currentPartyItem(state) !== null &&
    state.buzz.playerId !== playerId &&
    !state.buzz.waiting.includes(playerId) &&
    lockReason(state, playerId) === null &&
    state.buzzCooldowns[playerId] === undefined &&
    state.scoreboard.players.some((p) => p.id === playerId)
  );
}

const isFreshBuzz = (buzz: PartyBuzz) => buzz.playerId === null && !buzz.waiting.length && !buzz.lockedOut.length;

/** An auto-reveal timer holds off while a player is answering. */
export function timerMayReveal(state: PartyGameState): boolean {
  return state.buzz.playerId === null;
}

/** What `base` points come to for this player on the current song. */
export function pointsFor(state: PartyGameState, playerId: number, base = 1): number {
  return stakeApplies(state, playerId) ? base * state.stake!.multiplier : base;
}

function stakeApplies(state: PartyGameState, playerId: number): boolean {
  return state.stake !== null && (state.stake.playerId === null || state.stake.playerId === playerId);
}

/** What a player's answer to the open question earned: a kind for a year or score, null for nothing. */
function choiceEarned(state: PartyGameState, playerId: number): { points: number; kind: NumberResult["kind"] | null } | null {
  const pick = state.choicePicks[playerId];
  if (!state.choices || pick === undefined) return null;
  const { category, correct } = state.choices;
  if (isNameCategory(category)) return pick === correct ? { points: state.points.choices[category], kind: null } : null;
  const picks = state.scoreboard.players.flatMap((p) => state.choicePicks[p.id] ?? []);
  return numberResult(state.points.numbers[category], correct, pick, picks);
}

/** What marking a player right for the question gives: what they earned, or its plain value. */
function choiceWorth(state: PartyGameState, playerId: number): number {
  if (!state.choices) return 0;
  const { category } = state.choices;
  return choiceEarned(state, playerId)?.points ?? (isNameCategory(category) ? state.points.choices[category] : state.points.numbers[category].closest);
}

/** Once it plays on, everyone who just answered waits before buzzing again, unless a buzz is good for the whole song. */
function coolDown(state: PartyGameState, playerIds: number[], now: number): PartyGameState {
  const until = now + (rebuzzSeconds(state) ?? 0) * 1000;
  return until > now ? { ...state, buzzCooldowns: { ...state.buzzCooldowns, ...Object.fromEntries(playerIds.map((id) => [id, until])) } } : state;
}

/** Release the whole queue without scoring a wrong answer. Late joiners follow the same lock; players the host locked for good stay locked. */
function resetAllBuzzers(state: PartyGameState, lockAll: boolean): PartyGameState {
  return {
    ...state,
    playing: state.playing || state.buzz.playerId !== null,
    buzz: { ...NO_BUZZ, winnerId: state.buzz.winnerId },
    buzzCooldowns: {},
    lockAll,
    manualLocks: {},
    buzzedRight: [],
  };
}

/** Takes back one player's buzz, answer, wait or lock, so they can buzz again; nobody else's changes. */
function resetBuzzer(before: PartyGameState, id: number, now: number): PartyGameState {
  const state = before.heldLocks.includes(id) ? { ...before, heldLocks: before.heldLocks.filter((other) => other !== id) } : before;
  const { buzz } = state;
  const answering = buzz.playerId === id;
  const held = manuallyLocked(state, id) || answering || buzz.waiting.includes(id) || buzz.lockedOut.includes(id) || state.buzzedRight.includes(id) || state.buzzCooldowns[id] !== undefined;
  if (state.phase !== "guessing" || !held) return state;
  const without = { ...buzz, waiting: buzz.waiting.filter((other) => other !== id), lockedOut: buzz.lockedOut.filter((other) => other !== id) };
  const { [id]: _over, ...buzzCooldowns } = state.buzzCooldowns;
  const after = { ...state, manualLocks: { ...state.manualLocks, [id]: false }, buzzedRight: state.buzzedRight.filter((other) => other !== id), buzz: answering ? nextInLine(without) : without, buzzCooldowns };
  if (!answering || after.buzz.playerId !== null) return after;
  return coolDown({ ...after, playing: true }, without.lockedOut, now);
}

/** Points for whoever is answering are the host's yes: it plays on, and the host reveals a song when ready. */
function answerBuzz(before: PartyGameState, after: PartyGameState, now: number): PartyGameState {
  const id = after.buzz.playerId;
  const gained = id !== null && (after.roundPoints[id] ?? 0) > (before.roundPoints[id] ?? 0);
  if (!gained || after.phase !== "guessing") return after;
  if (currentPartyItem(after)?.video) return { ...coolDown(after, [...after.buzz.lockedOut, id], now), playing: true, buzz: { ...NO_BUZZ, winnerId: id } };
  const playsOn = { ...after, playing: true, buzzedRight: [...after.buzzedRight, id], buzz: { ...after.buzz, playerId: null, waiting: [], winnerId: after.buzz.winnerId ?? id } };
  return coolDown(playsOn, [...after.buzz.lockedOut, id], now);
}

/** Playing on past whoever is answering is the host's no. */
function passBuzz(state: PartyGameState, now: number): PartyGameState {
  const id = state.buzz.playerId;
  if (id === null) return state;
  const buzz = nextInLine({ ...state.buzz, lockedOut: [...state.buzz.lockedOut, id] });
  // Playback stays paused until everyone in line has answered. A video takes no points for a miss.
  const playing = buzz.playerId === null;
  const waits = playing ? coolDown(state, buzz.lockedOut, now) : state;
  if (currentPartyItem(state)?.video) return { ...waits, playing, buzz };
  // Hyper Risk: a wrong buzz from the staked player costs the same multiple.
  const atRisk = state.stake?.risk === true && stakeApplies(state, id);
  // In a team event a wrong buzz only locks the player out.
  const penalty = atRisk && !state.teamEvent ? pointsFor(state, id, state.points.answers.anime) : 0;
  const players = state.scoreboard.players.map((p) => (p.id === id ? { ...p, score: p.score - penalty } : p));
  const base = penalty ? countForSong({ ...waits, scoreboard: { ...state.scoreboard, players } }, id, -penalty) : waits;
  const judged = { ...base, playing, buzz };
  if (buzz.playerId !== null) return judged;
  // The timer held its reveal for this answer; once it is wrong, it lands.
  const timerExpired = state.timer?.autoReveal === true && now >= state.timer.endsAt;
  return timerExpired ? { ...judged, phase: "revealed", choicesLoading: false, revealedAtElapsed: state.position?.elapsed ?? 0 } : judged;
}

/** Whether points or marks for a video's question are still up, to be cleared once the host stops giving them. */
export function videoMarksUp(state: PartyGameState): boolean {
  const item = currentPartyItem(state);
  return item?.video !== undefined && (Object.keys(state.roundPoints).length > 0 || state.marks[item.token] !== undefined);
}

/** The next question of a video: its scores stay, what they were for starts over. Whoever is answering keeps their turn. */
function newRound(state: PartyGameState): PartyGameState {
  const item = currentPartyItem(state);
  if (!item?.video) return state;
  const { [item.token]: _held, ...marks } = state.marks;
  return { ...state, round: state.round + 1, marks, roundPoints: {}, buzz: state.buzz.playerId === null ? NO_BUZZ : { ...state.buzz, winnerId: null } };
}

/** The boxes phones fill in: a category worth nothing is left out. */
function typedFields(state: PartyGameState): TypedField[] {
  const { answers } = state.points;
  return TYPED_FIELDS.filter((field) => answers[field] > 0 && (field !== "slot" || answers.anime > 0));
}

function canType(state: PartyGameState): boolean {
  const item = currentPartyItem(state);
  return state.typingEnabled && state.phase === "guessing" && item !== null && !item.video && state.choices === null && !state.choicesLoading;
}

function moveMarks(marks: PartyGameState["marks"], from: string, to: string): PartyGameState["marks"] {
  const { [from]: held, ...others } = marks;
  return held ? { ...others, [to]: held } : others;
}

function markWorth(state: PartyGameState, item: PartyQueueItem, playerId: number, mark: PartyMark): number {
  // The bonus is what the host set for the box: a stake does not multiply it.
  if (mark === "own") return item.loot?.bonus ?? 0;
  return pointsFor(state, playerId, mark === "choice" ? choiceWorth(state, playerId) : state.points.answers[mark]);
}

/** Marks a player right for one thing on the current song, or takes the mark and its points back. */
function setMark(state: PartyGameState, playerId: number, mark: PartyMark, on: boolean): PartyGameState {
  const item = currentPartyItem(state);
  if (!item || !state.scoreboard.players.some((p) => p.id === playerId)) return state;
  if (state.teamEvent) return on ? scoreTeam(state, playerId, mark, markWorth(state, item, playerId, mark)) : scoreTeam(state, playerId, mark, null);
  // Once an event is over its songs' points are in everyone's scores, and one player's mark no longer speaks for the team.
  if (item.teamEvent !== undefined) return state;
  const songMarks = state.marks[item.token] ?? {};
  const { [mark]: held, ...others } = songMarks[playerId] ?? {};
  if ((held !== undefined) === on) return state;
  if (on && mark === "choice" && !state.choices) return state;
  const given = on ? markWorth(state, item, playerId, mark) : 0;
  const delta = given - (held ?? 0);
  const marked: PartyGameState = {
    ...state,
    marks: { ...state.marks, [item.token]: { ...songMarks, [playerId]: on ? { ...others, [mark]: given } : others } },
    scoreboard: { ...state.scoreboard, players: state.scoreboard.players.map((p) => (p.id === playerId ? { ...p, score: p.score + delta } : p)) },
    buzz: !on && mark === "anime" && state.buzz.winnerId === playerId ? { ...state.buzz, winnerId: null } : state.buzz,
  };
  return delta === 0 ? marked : countForSong(marked, playerId, delta);
}

/** Gives a player's whole team points on the current song, or takes them back: null points take the mark back. */
function scoreTeam(state: PartyGameState, playerId: number, mark: PartyMark | null, points: number | null): PartyGameState {
  const event = state.teamEvent;
  const item = currentPartyItem(state);
  const { players } = state.scoreboard;
  const teamId = players.find((p) => p.id === playerId)?.teamId ?? null;
  // The last song can still be corrected while the winners are up, until the points are paid out.
  if (!event || event.results || event.phase === "intro" || item?.teamEvent !== event.id || teamId === null) return state;
  const award = { token: item.token, teamId, mark, points: points ?? 0, members: players.filter((p) => p.teamId === teamId).map((p) => p.id) };
  const change = mark === null ? adjustTeam(event, award) : markTeam(event, award, points !== null);
  if (!change) return state;
  const marked = {
    ...state,
    teamEvent: { ...event, awards: change.awards },
    marks: { ...state.marks, [item.token]: teamMarks(change.awards, item.token) },
  };
  const present = new Set(players.map((p) => p.id));
  return change.gains.reduce((held, [id, gained]) => (present.has(id) ? countForSong(held, id, gained) : held), marked);
}

/** Puts everyone in the teams drawn, numbered from the event's id, and gives their captains the time to name them. */
function seatTeams(state: PartyGameState, event: PartyTeamEvent, drawn: TeamDraw, random: () => number, now: number): PartyGameState {
  const teamOf = Object.fromEntries(drawn.flatMap(({ members }, n) => members.map((id) => [id, event.id + n])));
  const players = state.scoreboard.players.map((p) => ({ ...p, teamId: teamOf[p.id] ?? null }));
  const teams = drawn.map(({ name }, n) => ({ id: event.id + n, name }));
  const captains = pickCaptains(teams, players, random);
  return {
    ...state,
    teamEvent: { ...event, captains, drawUntil: now + TEAM_DRAW_MS, namingUntil: Object.keys(captains).length ? now + TEAM_DRAW_MS + TEAM_NAMING_MS : null },
    scoreboard: { ...state.scoreboard, players, teams, nextTeamId: Math.max(state.scoreboard.nextTeamId, event.id + drawn.length) },
  };
}

function nameTeam(state: PartyGameState, playerId: number, name: string): PartyGameState {
  const event = state.teamEvent;
  const teamId = Object.entries(event?.captains ?? {}).find(([, captain]) => captain === playerId)?.[0];
  if (!event || event.namingUntil === null || teamId === undefined) return state;
  if (state.scoreboard.teams.some((t) => t.id !== Number(teamId) && sameName(t.name, name))) return state;
  const { [Number(teamId)]: _named, ...captains } = event.captains;
  const named = applyScore(state, { type: "score", op: "teamRename", id: Number(teamId), name });
  return { ...named, teamEvent: { ...event, captains, namingUntil: Object.keys(captains).length ? event.namingUntil : null } };
}

/** The game underneath stops where it is. */
function openTeamEvent(state: PartyGameState, command: Extract<PartyInternalCommand, { type: "teamEventOpen" }>, random: () => number, now: number): PartyGameState {
  if (state.teamEvent || state.loot || state.summaryVisible || command.teams.length < 2) return state;
  const { players, teams, nextTeamId } = state.scoreboard;
  const event: PartyTeamEvent = {
    id: nextTeamId,
    phase: "intro",
    label: command.label,
    perTeam: command.perTeam,
    songs: { wanted: command.wanted, found: 0, ready: false, error: null },
    captains: {},
    namingUntil: null,
    drawUntil: 0,
    awards: [],
    results: null,
    before: {
      buzzerEnabled: state.buzzerEnabled,
      typingEnabled: state.typingEnabled,
      playing: state.playing,
      teams,
      teamOf: Object.fromEntries(players.flatMap((p) => (p.teamId === null ? [] : [[p.id, p.teamId]]))),
    },
  };
  return seatTeams({ ...state, playing: false, timer: null, skipping: false, skipVotes: [] }, event, command.teams, random, now);
}

/** The event's songs go ahead of whatever was waiting, which carries on after them. */
function beginTeamEvent(state: PartyGameState, songs: PartyQueueItem[], random: () => number): PartyGameState {
  const event = state.teamEvent;
  if (event?.phase !== "intro" || !songs.length) return state;
  const played = state.queue.slice(0, state.index + 1);
  const own = songs.map((song) => ({ ...song, manual: true, teamEvent: event.id }));
  const queue = [...played, ...own, ...state.queue.slice(state.index + 1)];
  const started = { ...state, queue, teamEvent: { ...event, phase: "playing" as const }, buzzerEnabled: true, typingEnabled: false };
  return { ...atItem(started, played.length, random), playing: true };
}

/** No more songs: the winners go up, and any of its songs still waiting are dropped. */
function finishTeamEvent(state: PartyGameState): PartyGameState {
  const event = state.teamEvent!;
  const queue = state.queue.filter((item, at) => at <= state.index || item.teamEvent !== event.id);
  return { ...revealed(state), queue, playing: false, timer: null, skipping: false, skipVotes: [], teamEvent: { ...event, phase: "winner" } };
}

/** Everyone's share goes into their own score. */
function payTeamEvent(state: PartyGameState): PartyGameState {
  const event = state.teamEvent!;
  if (event.results) return state;
  const results = teamEventResults(event, state.scoreboard.players);
  const players = state.scoreboard.players.map((p) => ({ ...p, score: p.score + teamEventEarned(event, p.id) }));
  return { ...state, teamEvent: { ...event, phase: "scores", results }, scoreboard: { ...state.scoreboard, players } };
}

/** Puts back what the event changed. */
function closeTeamEvent(state: PartyGameState): PartyGameState {
  const { before } = state.teamEvent!;
  return {
    ...state,
    teamEvent: null,
    buzzerEnabled: before.buzzerEnabled,
    typingEnabled: before.typingEnabled,
    scoreboard: {
      ...state.scoreboard,
      teams: before.teams,
      players: state.scoreboard.players.map((p) => ({ ...p, teamId: before.teamOf[p.id] ?? null })),
    },
  };
}

function moveTeamEvent(state: PartyGameState, op: "end" | "continue", random: () => number): PartyGameState {
  const event = state.teamEvent;
  if (!event) return state;
  if (op === "end") {
    if (event.phase === "intro") return { ...closeTeamEvent(state), playing: event.before.playing };
    return event.phase === "playing" ? finishTeamEvent(state) : state;
  }
  if (event.phase === "winner") return payTeamEvent(state);
  if (event.phase !== "scores") return state;
  const closed = closeTeamEvent(state);
  if (closed.index < closed.queue.length - 1) return { ...atItem(closed, closed.index + 1, random), playing: true };
  // An endless queue is still looking for its next song.
  return closed.endless ? closed : endGame(closed);
}

const SONG_COMMANDS = new Set<string>(["play", "next", "previous", "jump", "seek", "reveal", "timer"]);
const OFF_IN_TEAM_EVENT = new Set<string>(["choices", "stake", "buzzer", "typing", "lightning", "live"]);

/** What the host cannot do while an event runs. */
function heldByTeamEvent({ teamEvent: event, queue, index }: PartyGameState, command: PartyCommand | PartyInternalCommand): boolean {
  if (!event) return false;
  if (OFF_IN_TEAM_EVENT.has(command.type) || (command.type === "summary" && command.visible) || command.type === "lootQuiz") return true;
  if (event.phase !== "playing") return SONG_COMMANDS.has(command.type);
  const inEvent = (at: number) => queue[at]?.teamEvent === event.id;
  if (command.type === "previous") return !inEvent(index - 1);
  if (command.type === "jump") return !inEvent(command.index);
  // A replacement would come from the endless choices, not the event's category.
  return command.type === "queueReroll" && inEvent(command.index);
}

/** Seats anyone without a team, and keeps the event's songs together ahead of everything else waiting. */
function keepTeamEvent(before: PartyGameState, after: PartyGameState): PartyGameState {
  const event = after.teamEvent;
  if (!event || after === before) return after;
  let { queue } = after;
  if (queue !== before.queue) {
    const upcoming = queue.slice(after.index + 1);
    const own = (item: PartyQueueItem) => item.teamEvent === event.id;
    queue = [...queue.slice(0, after.index + 1), ...upcoming.filter(own), ...upcoming.filter((item) => !own(item))];
  }
  if (after.scoreboard.players === before.scoreboard.players || before.teamEvent === null || event.phase === "winner" || event.phase === "scores") return { ...after, queue };
  const { teams } = after.scoreboard;
  const players = [...after.scoreboard.players];
  for (const [at, p] of players.entries()) {
    if (p.teamId === null && (!p.phone || p.connected)) players[at] = { ...p, teamId: smallestTeam(event, teams, players) };
  }
  return { ...after, queue, scoreboard: { ...after.scoreboard, players }, teamEvent: { ...event, captains: replaceCaptains(event.captains, players) } };
}

/** A clip swapped in for an event's song is still that song. */
function inSameEvent(replaced: PartyQueueItem, replacement: PartyQueueItem): PartyQueueItem {
  return replaced.teamEvent === undefined ? replacement : { ...replacement, teamEvent: replaced.teamEvent, manual: true };
}

function renameAwards(event: PartyTeamEvent | null, from: string, to: string): PartyTeamEvent | null {
  return event && { ...event, awards: event.awards.map((award) => (award.token === from ? { ...award, token: to } : award)) };
}

// The song is credited to whoever is up on it, so taking a mistaken point back
// also takes them off the results screen.
function countForSong(state: PartyGameState, playerId: number, delta: number): PartyGameState {
  const { token } = currentPartyItem(state)!;
  const total = (state.roundPoints[playerId] ?? 0) + delta;
  const others = (state.awards[token] ?? []).filter((id) => id !== playerId);
  const scored = total > 0;
  return {
    ...state,
    // A net zero stays listed: the display needs it to show what was taken away.
    roundPoints: { ...state.roundPoints, [playerId]: total },
    awards: { ...state.awards, [token]: scored ? [...others, playerId] : others },
    buzz: !scored && state.buzz.winnerId === playerId ? { ...state.buzz, winnerId: null } : state.buzz,
  };
}

function applyInternal(state: PartyGameState, command: Exclude<PartyInternalCommand, { type: "playerSkip" }>): PartyGameState {
  const { players } = state.scoreboard;
  const withPlayers = (next: PartyPlayer[]) => ({ ...state, scoreboard: { ...state.scoreboard, players: next } });
  if (command.type === "playerJoin") {
    if (command.claimId !== null) {
      return players.some((p) => p.id === command.claimId)
        ? withPlayers(players.map((p) => (p.id === command.claimId ? { ...p, name: command.name, phone: true } : p)))
        : state;
    }
    if (players.length >= PLAYER_LIMIT) return state;
    return {
      ...withPlayers([...players, { id: state.nextPlayerId, name: command.name, score: 0, phone: true, connected: false, teamId: null }]),
      nextPlayerId: state.nextPlayerId + 1,
    };
  }
  if (command.type === "cooldownOver") {
    const waiting = Object.entries(state.buzzCooldowns).filter(([, until]) => until > command.now);
    return waiting.length === Object.keys(state.buzzCooldowns).length ? state : { ...state, buzzCooldowns: Object.fromEntries(waiting) };
  }
  if (command.type === "buzz") {
    if (!canBuzz(state, command.playerId)) return state;
    // Someone already got this question of the video, so this buzz is for the one after it.
    if (currentPartyItem(state)?.video && state.buzz.winnerId !== null) return applyInternal(newRound(state), command);
    const buzzedAt = command.heard === undefined ? state.buzzedAt : { ...state.buzzedAt, [command.playerId]: command.heard };
    return state.buzz.playerId === null
      ? { ...state, playing: false, buzzedAt, buzz: { ...state.buzz, playerId: command.playerId, lockedOut: rebuzzSeconds(state) === null ? state.buzz.lockedOut : [] } }
      : { ...state, buzz: { ...state.buzz, waiting: [...state.buzz.waiting, command.playerId] } };
  }
  if (command.type === "choicePick") {
    const held = state.choicePicks[command.playerId];
    // Any answer can be changed until the reveal.
    const open = state.choices !== null && state.phase === "guessing" && held !== command.pick;
    const valid = state.choices !== null && pickAllowed(state.choices, command.pick);
    return open && valid && players.some((p) => p.id === command.playerId)
      ? { ...state, choicePicks: { ...state.choicePicks, [command.playerId]: command.pick } }
      : state;
  }
  if (command.type === "typedAnswer") {
    const open = canType(state) && command.song === state.index + 1 && players.some((p) => p.id === command.playerId);
    if (!open) return state;
    const others = state.typedReady.filter((id) => id !== command.playerId);
    return { ...state, typed: { ...state.typed, [command.playerId]: command.answer }, typedReady: command.ready ? [...others, command.playerId] : others };
  }
  if (command.type === "skipVote") {
    const voted = state.skipVotes.includes(command.playerId);
    const known = players.some((p) => p.id === command.playerId);
    if (!skipVote(state) || command.song !== state.index + 1 || !known || voted === command.on) return state;
    return { ...state, skipVotes: command.on ? [...state.skipVotes, command.playerId] : state.skipVotes.filter((id) => id !== command.playerId) };
  }
  if (command.type === "loot") {
    if (state.teamEvent && command.status) return state;
    return { ...state, loot: command.status, playing: state.playing && command.status === null };
  }
  if (command.type === "choicesReady") {
    return state.choicesLoading ? { ...state, choicesLoading: false, choices: command.choices, choicePicks: {} } : state;
  }
  const target = players.find((p) => p.id === command.id);
  if (!target || !target.phone || target.connected === command.connected) return state;
  return withPlayers(players.map((p) => (p.id === command.id ? { ...p, connected: command.connected } : p)));
}

/** Card ids already waiting after the song on screen. */
export function upcomingCardIds(state: Pick<PartyGameState, "queue" | "index">): Set<number> {
  return new Set(state.queue.slice(state.index + 1).map((item) => item.cardId));
}

/**
 * The queue after placing `cardIds` into a running game, in their given order,
 * either right after the song on screen or at the bottom. A song already
 * waiting moves there; one not waiting comes from `loaded` (a fresh copy for a
 * song already played); the song on screen is left alone. Null when nothing
 * changes.
 */
export function placeInQueue(
  state: Pick<PartyGameState, "queue" | "index">,
  cardIds: number[],
  loaded: PartyQueueItem[],
  position: PartyAddPosition,
): PartyQueueItem[] | null {
  const played = state.queue.slice(0, state.index + 1);
  let upcoming = state.queue.slice(state.index + 1);
  const currentId = state.queue[state.index]?.cardId;
  const fresh = new Map(loaded.map((item) => [item.cardId, item]));
  let room = PARTY_LOAD_MAX - state.queue.length;
  const placed: PartyQueueItem[] = [];
  for (const id of new Set(cardIds)) {
    if (id === currentId) continue;
    const waiting = upcoming.find((item) => item.cardId === id);
    if (waiting) {
      upcoming = upcoming.filter((item) => item !== waiting);
      placed.push({ ...waiting, manual: true });
      continue;
    }
    const item = fresh.get(id);
    if (item && room > 0) {
      placed.push(item);
      room--;
    }
  }
  if (!placed.length) return null;
  const queue = position === "next" ? [...played, ...placed, ...upcoming] : [...played, ...upcoming, ...placed];
  const same = queue.length === state.queue.length && queue.every((item, i) => item.token === state.queue[i]!.token);
  return same ? null : queue;
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

function revealed(state: PartyGameState): PartyGameState {
  if (state.phase === "revealed" || state.queue[state.index]!.video) return state;
  return { ...state, phase: "revealed", choicesLoading: false, revealedAtElapsed: state.position?.elapsed ?? 0, buzz: { ...state.buzz, playerId: null, waiting: [] } };
}

/**
 * The results are the end of the game: the song on screen is answered and plays
 * out under them, and nothing moves on until the host starts a new game or keeps
 * playing. A quiz video could run for an hour, so it stops at once.
 */
function endGame(state: PartyGameState): PartyGameState {
  if (state.summaryVisible) return state;
  const video = state.queue[state.index]!.video;
  return { ...revealed(state), summaryVisible: true, timer: null, skipping: false, skipVotes: [], ...(video ? { playing: false } : {}) };
}

function bubbleLook({ effects, options, bubbleLook: rolled }: PartyGameState): PartyBubbles {
  return ((effects.random || options.randomBubbles) && rolled) || options.bubbles;
}

// Only the Effects panel can set "Clear over", so a song's own effects follow the kept one.
function withKeptClear(effects: PartyEffects | undefined, kept: PartyEffects | null): PartyEffects | undefined {
  return effects && kept?.decay ? { ...effects, decay: true, decaySeconds: kept.decaySeconds } : effects;
}

/** The kept effects after a change for the next song: only what the host changed, not what that song gets by itself. */
function keptWithNext(state: PartyGameState, effects: PartyEffects): PartyEffects | null {
  const { keptEffects: kept, nextEffects } = state;
  return kept && changeKept(kept, nextEffects ?? withKeptClear(state.queue[state.index + 1]?.effects, kept) ?? kept, effects);
}

// A move keeps a playing game playing, so Next is one tap rather than Next
// then Play; a paused game stays paused.
function atItem(state: PartyGameState, index: number, random: () => number): PartyGameState {
  const item = state.queue[index];
  // A video is made to be watched as it is, from its start.
  const kept = item?.video ? null : state.keptEffects;
  const partSeconds = !item?.video && !state.lightning && state.options.songPart.enabled ? state.options.songPart.seconds : null;
  const own = withKeptClear(item?.effects, kept);
  const byHost = item?.effectsFrom === "auto" ? undefined : own;
  return {
    ...state,
    index,
    round: 1,
    phase: "guessing",
    startAt: 0,
    seekTo: null,
    position: null,
    // A lightning round always plays a random slice of each song.
    startFraction: !item?.video && (state.lightning || partSeconds !== null) ? random() : 0,
    partSeconds,
    effects: rollEffects(byHost ?? state.nextEffects ?? own ?? kept ?? NO_EFFECTS, FULL_EFFECTS, random),
    clearFrom: 0,
    bubbleLook: rollBubbles(random),
    nextEffects: null,
    live: null,
    choices: null,
    choicesLoading: false,
    choicePicks: {},
    stake: null,
    revealedAtElapsed: null,
    timer: null,
    buzz: NO_BUZZ,
    buzzCooldowns: {},
    lockAll: false,
    manualLocks: {},
    buzzedRight: [],
    buzzedAt: {},
    skipGrants: [],
    typed: {},
    typedReady: [],
    themeHistory: null,
    typedContext: undefined,
    roundPoints: {},
    skipVotes: [],
    skipping: false,
    showList: false,
    showListLine: 0,
    summaryVisible: false,
  };
}

/**
 * Returns the next state, or the same object when the command changes
 * nothing. `loaded` is the resolved queue for a `load` command.
 */
export function applyPartyCommand(
  state: PartyGameState,
  command: PartyCommand | PartyInternalCommand,
  options: { loaded?: PartyQueueItem[]; random?: () => number; now?: () => number; choices?: PartyChoices; keepUpcoming?: boolean } = {},
): PartyGameState {
  if (command.type === "playerSkip") {
    if (command.song !== state.index + 1 || !canSkipDirectly(state, command.playerId)) return state;
    return applyPartyCommand(state, { type: "next" }, options);
  }
  if (command.type === "cardEdited") {
    const { cardId, songTitle, themeSlot, artistName } = command;
    if (!state.queue.some((item) => item.cardId === cardId)) return state;
    const queue = state.queue.map((item) => (item.cardId === cardId ? { ...item, answer: { ...item.answer, songTitle, themeSlot, artistName } } : item));
    const session = {
      ...state.session,
      songs: state.session.songs.map((song) => (song.cardId === cardId ? { ...song, answer: { ...song.answer, songTitle, themeSlot, artistName } } : song)),
    };
    return { ...state, queue, session, version: state.version + 1 };
  }
  if (command.type === "queueClip") return swapQueueClip(state, command.index, options.loaded?.[0]);
  if (command.type === "playerJoin" || command.type === "playerConnection" || command.type === "buzz" || command.type === "cooldownOver" || command.type === "choicePick" || command.type === "typedAnswer" || command.type === "skipVote" || command.type === "loot" || command.type === "choicesReady") {
    const next = keepTeamEvent(state, applyInternal(state, command));
    return next === state ? state : { ...next, version: state.version + 1 };
  }
  if (heldByTeamEvent(state, command)) return state;
  if (state.teamEvent && (command.type === "clear" || (command.type === "load" && !command.append))) {
    // A new game ends the event, but not without the points earned in it.
    const called = moveTeamEvent(state, "end", () => 0);
    const closed = called.teamEvent ? closeTeamEvent(recordSession(called, payTeamEvent(called))) : called;
    return applyPartyCommand({ ...closed, version: state.version + 1 }, command, options);
  }
  const hasItem = state.index >= 0 && state.index < state.queue.length;
  const random = options.random ?? Math.random;
  const now = options.now ?? Date.now;
  let next: PartyGameState = state;

  switch (command.type) {
    case "load": {
      const loaded = options.loaded ?? [];
      if (command.append && hasItem) {
        const ids = command.shuffle ? shuffled(command.cardIds, random) : command.cardIds;
        const queue = placeInQueue(state, ids, loaded, command.position ?? "end");
        if (queue) next = { ...state, queue };
        break;
      }
      if (!loaded.length) return state;
      const ordered = command.shuffle ? shuffled(loaded, random) : loaded;
      next = atItem({ ...state, queue: ordered, playing: false, awards: {}, marks: {} }, 0, random);
      break;
    }
    case "play":
    case "pause":
      if (command.type === "play" && hasItem && !state.playing && state.buzz.playerId !== null && state.phase === "guessing") {
        next = passBuzz(state, now());
      } else if (hasItem && state.playing !== (command.type === "play")) next = { ...state, playing: command.type === "play" };
      break;
    case "seek":
      if (hasItem) {
        next = { ...state, seekTo: command.seconds, seekSeq: state.seekSeq + 1 };
        if (command.skip) next = { ...next, skipSeq: state.skipSeq + 1 };
        // The host going back into the song calls off the move that was coming.
        else if (state.skipping) next = { ...next, skipping: false, skipVotes: [] };
      }
      break;
    case "next":
      if (state.teamEvent && state.queue[state.index + 1]?.teamEvent !== state.teamEvent.id) next = finishTeamEvent(state);
      else if (hasItem && state.index < state.queue.length - 1) next = atItem(state, state.index + 1, random);
      // Past the last song there is nothing to play, so the game ends on its results.
      else if (hasItem) next = endGame(state);
      break;
    case "previous":
      if (hasItem && state.index > 0) next = atItem(state, state.index - 1, random);
      break;
    case "jump":
      if (hasItem && command.index < state.queue.length && command.index !== state.index) {
        next = atItem(state, command.index, random);
      }
      break;
    case "lightning":
      next = { ...state, lightning: command.config };
      break;
    case "live":
      if (hasItem && state.phase === "guessing") {
        next = { ...state, live: command.config ? { ...command.config, offset: state.position?.elapsed ?? 0 } : null };
      }
      break;
    case "stake":
      if (hasItem) next = { ...state, stake: command.config };
      break;
    case "choices":
      if (hasItem && state.phase === "guessing") {
        const choices = command.enabled ? (options.choices ?? null) : null;
        next = {
          ...state,
          choices,
          choicesLoading: command.enabled && choices === null,
          choiceCategory: command.category ?? state.choiceCategory,
          choicePicks: {},
        };
      }
      break;
    case "endless":
      next = { ...state, endless: command.config };
      // A change to a running endless queue takes effect from the very next song:
      // its own picks still to come are dropped so the store refills them.
      // A resend of the same settings (keepUpcoming) leaves them be.
      if (state.endless && command.config && hasItem && !options.keepUpcoming) {
        const queue = state.queue.filter((item, i) => i <= state.index || item.manual === true);
        if (queue.length !== state.queue.length) next = { ...next, queue };
      }
      break;
    case "revealFields":
      next = { ...state, revealFields: command.fields };
      break;
    case "scoresOnReveal":
      if (state.scoresOnReveal !== command.enabled) next = { ...state, scoresOnReveal: command.enabled };
      break;
    case "showList":
      if (command.enabled && (state.phase !== "revealed" || currentPartyItem(state)?.video)) break;
      if (state.showList !== command.enabled) next = { ...state, showList: command.enabled, showListLine: 0 };
      break;
    case "showListScroll":
      if (command.token === currentPartyItem(state)?.token && command.line !== state.showListLine) next = { ...state, showListLine: command.line };
      break;
    case "voteSkip":
      if (state.voteSkip !== command.enabled) next = { ...state, voteSkip: command.enabled, skipVotes: [] };
      break;
    case "autoAdvance":
      if (state.autoAdvance !== command.enabled) next = { ...state, autoAdvance: command.enabled };
      break;
    case "displayTheme":
      if (state.displayTheme !== command.theme) next = { ...state, displayTheme: command.theme };
      break;
    case "options":
      next = { ...state, options: command.options };
      break;
    case "bubbleLook":
      if (hasItem) next = { ...state, bubbleLook: command.bubbles };
      break;
    case "censorSettings":
      next = { ...state, censorSettings: command.settings };
      break;
    case "changeSource": {
      // The store picks the other clip; the new token makes the display reload.
      const replacement = options.loaded?.[0];
      if (hasItem && replacement) {
        const replaced = state.queue[state.index]!;
        const { [replaced.token]: held, ...awards } = state.awards;
        const queue = [...state.queue];
        queue[state.index] = inSameEvent(replaced, replacement);
        next = {
          ...state,
          queue,
          teamEvent: renameAwards(state.teamEvent, replaced.token, replacement.token),
          awards: held ? { ...awards, [replacement.token]: held } : awards,
          marks: moveMarks(state.marks, replaced.token, replacement.token),
          session: renameSessionToken(state.session, replaced.token, replacement.token),
          position: null,
          seekTo: null,
          skipping: false,
        };
      }
      break;
    }
    case "queueShuffle": {
      // Only the songs still to come move; the one on screen and those played stay.
      const from = state.index + 1;
      if (hasItem && state.queue.length - from > 1) {
        const upcoming = shuffled(state.queue.slice(from), random);
        next = { ...state, queue: [...state.queue.slice(0, from), ...upcoming] };
      }
      break;
    }
    case "lootQuiz": {
      // Songs already played stay for going back to; whatever was still waiting makes way for what was looted.
      // Marked as the host's own, so a change to a running endless playlist leaves them be.
      const looted = shuffled(options.loaded ?? [], random).map((item) => ({ ...item, manual: true }));
      if (!looted.length) break;
      const played = state.queue.slice(0, state.index + 1);
      next = { ...atItem({ ...state, queue: [...played, ...looted], loot: null }, played.length, random), playing: true };
      break;
    }
    case "teamEventOpen":
      next = openTeamEvent(state, command, random, now());
      break;
    case "teamEventTeams":
      if (state.teamEvent?.phase === "intro" && command.teams.length > 1) next = seatTeams(state, state.teamEvent, command.teams, random, now());
      break;
    case "teamEventSongs": {
      const { label, found, ready, error } = command;
      if (state.teamEvent?.phase === "intro") next = { ...state, teamEvent: { ...state.teamEvent, label, songs: { ...state.teamEvent.songs, found, ready, error } } };
      break;
    }
    case "teamName":
      next = nameTeam(state, command.playerId, command.name);
      break;
    case "teamNamingOver":
      if (state.teamEvent?.namingUntil) next = { ...state, teamEvent: { ...state.teamEvent, captains: {}, namingUntil: null } };
      break;
    case "teamEventBegin":
      next = beginTeamEvent(state, options.loaded ?? [], random);
      break;
    case "teamEvent":
      next = moveTeamEvent(state, command.op, random);
      break;
    case "queueClear":
      // An endless playlist fills it again with new picks.
      if (hasItem && state.queue.length > state.index + 1) next = { ...state, queue: state.queue.slice(0, state.index + 1) };
      break;
    case "queueReroll": {
      // The store picks the replacement; without one the song stays.
      const replacement = options.loaded?.[0];
      if (hasItem && replacement && command.index > state.index && command.index < state.queue.length) {
        const replaced = state.queue[command.index]!;
        const { [replaced.token]: _dropped, ...awards } = state.awards;
        const queue = [...state.queue];
        queue[command.index] = replacement;
        next = { ...state, queue, awards };
      }
      break;
    }
    case "timer":
      if (hasItem) next = { ...state, timer: { seconds: command.seconds, endsAt: now() + command.seconds * 1000, autoReveal: command.autoReveal } };
      break;
    case "timerStop":
      if (state.timer) next = { ...state, timer: null };
      break;
    case "score":
      next = answerBuzz(state, applyScore(state, command), now());
      break;
    case "banner":
      if (command.text !== null) next = { ...state, banner: { text: command.text, shownAt: now() } };
      else if (state.banner) next = { ...state, banner: null };
      break;
    case "rules":
      if (command.text !== state.rules || JSON.stringify(command.colors ?? []) !== JSON.stringify(state.ruleColors)) {
        next = { ...state, rules: command.text, ruleColors: command.colors ?? [] };
      }
      break;
    case "joinInfo":
      if (state.joinInfoVisible !== command.visible) next = { ...state, joinInfoVisible: command.visible };
      break;
    case "buzzer":
      if (state.buzzerEnabled !== command.enabled) next = { ...state, buzzerEnabled: command.enabled, typingEnabled: state.typingEnabled && !command.enabled, buzz: { ...state.buzz, waiting: [] } };
      break;
    case "skipGrant":
      if (skippable(state) && state.scoreboard.players.some((p) => p.phone && p.id === command.id) && state.skipGrants.includes(command.id) !== command.enabled) {
        next = { ...state, skipGrants: command.enabled ? [...state.skipGrants, command.id] : state.skipGrants.filter((id) => id !== command.id) };
      }
      break;
    case "buzzLock":
      if (command.id !== undefined && command.hold) {
        if (!state.scoreboard.players.some((p) => p.id === command.id) || state.heldLocks.includes(command.id)) break;
        const released = resetBuzzer(state, command.id, now());
        next = { ...released, heldLocks: [...released.heldLocks, command.id] };
        break;
      }
      if (!hasItem || !state.buzzerEnabled || state.phase !== "guessing") break;
      if (command.id === undefined) {
        // Shift+G toggles the song-wide lock, regardless of individual overrides.
        next = resetAllBuzzers(state, !state.lockAll);
      } else if (state.scoreboard.players.some((p) => p.id === command.id)) {
        const released = resetBuzzer(state, command.id, now());
        next = { ...released, manualLocks: { ...released.manualLocks, [command.id]: true } };
      }
      break;
    case "buzzReset":
      if (command.id !== undefined) next = resetBuzzer(state, command.id, now());
      else if (state.phase === "guessing" && (state.lockAll || Object.values(state.manualLocks).some(Boolean) || state.buzzedRight.length || !isFreshBuzz(state.buzz) || Object.keys(state.buzzCooldowns).length)) {
        // Playback only stopped for whoever was answering, so it carries on.
        next = resetAllBuzzers(state, false);
      }
      break;
    case "typing":
      // Typing takes the buzzer's place on the phones, so only one is ever on.
      if (state.typingEnabled !== command.enabled) {
        next = { ...state, typingEnabled: command.enabled, buzzerEnabled: state.buzzerEnabled && !command.enabled, buzz: { ...state.buzz, waiting: [] } };
      }
      break;
    case "points":
      // Marks already given keep their points; new ones use the new values.
      next = { ...state, points: command.points };
      break;
    case "summary":
      if (hasItem && command.visible) next = endGame(state);
      else if (state.summaryVisible) next = { ...state, summaryVisible: false };
      break;
    case "queueRemove":
      // Only songs still to come: the current one moves on with Next.
      if (hasItem && command.index > state.index && command.index < state.queue.length) {
        const removed = state.queue[command.index]!;
        const { [removed.token]: _dropped, ...awards } = state.awards;
        next = { ...state, queue: state.queue.filter((_, i) => i !== command.index), awards };
      }
      break;
    case "queueEffects":
      if (hasItem && command.index > state.index && command.index < state.queue.length) {
        const queue = [...state.queue];
        const { effects: _old, ...item } = queue[command.index]!;
        queue[command.index] = { ...item, ...(command.effects ? { effects: unrolled(command.effects) } : {}), effectsFrom: "host" };
        next = { ...state, queue };
      }
      break;
    case "queueMove":
      if (
        hasItem &&
        command.from !== command.to &&
        Math.min(command.from, command.to) > state.index &&
        Math.max(command.from, command.to) < state.queue.length
      ) {
        const queue = [...state.queue];
        const [moved] = queue.splice(command.from, 1);
        queue.splice(command.to, 0, moved!);
        next = { ...state, queue };
      }
      break;
    case "songVolume":
      if (state.songVolume !== command.volume) next = { ...state, songVolume: command.volume };
      break;
    case "music":
      if (state.music.enabled !== command.enabled || state.music.volume !== command.volume) {
        next = { ...state, music: { enabled: command.enabled, volume: command.volume } };
      }
      break;
    case "effects":
      if (command.target === "next") {
        next = {
          ...state,
          nextEffects: command.effects && unrolled(command.effects),
          keptEffects: command.once ? state.keptEffects : command.effects && keptWithNext(state, command.effects),
        };
      } else if (!command.effects) {
        next = { ...state, effects: NO_EFFECTS, keptEffects: null, clearFrom: 0 };
      } else {
        const rolls = command.effects.random === true && !state.effects.random;
        const wanted = rolls ? rollEffects(command.effects, FULL_EFFECTS, random) : command.effects;
        next = {
          ...state,
          ...changeEffects(state.effects, state.clearFrom, wanted, state.position?.elapsed ?? 0),
          keptEffects: command.once ? state.keptEffects : state.keptEffects && changeKept(state.keptEffects, state.effects, command.effects),
          nextEffects: !command.once && state.keptEffects && state.nextEffects ? changeKept(state.nextEffects, state.effects, command.effects) : state.nextEffects,
          ...(rolls ? { bubbleLook: rollBubbles(random) } : {}),
        };
      }
      break;
    case "effectsKeep":
      next = { ...state, keptEffects: command.effects && unrolled(command.effects) };
      break;
    case "reveal":
      if (hasItem) next = revealed(state);
      break;
    case "newRound":
      next = newRound(state);
      break;
    case "clear":
      if (state.index !== -1 || state.queue.length) {
        next = initialPartyState(state.version, state.effects, state.lightning, {
          scoreboard: state.scoreboard,
          nextPlayerId: state.nextPlayerId,
          music: state.music,
          songVolume: state.songVolume,
          joinInfoVisible: state.joinInfoVisible,
          rules: state.rules,
          ruleColors: state.ruleColors,
          buzzerEnabled: state.buzzerEnabled,
          typingEnabled: state.typingEnabled,
          points: state.points,
          heldLocks: state.heldLocks,
          // End game ends an endless queue too; otherwise it would refill at once.
          endless: null,
          revealFields: state.revealFields,
          autoAdvance: state.autoAdvance,
          scoresOnReveal: state.scoresOnReveal,
          voteSkip: state.voteSkip,
          options: state.options,
          displayTheme: state.displayTheme,
          censorSettings: state.censorSettings,
          skipSeq: state.skipSeq,
          shotSeq: state.shotSeq,
          keptEffects: state.keptEffects,
          choiceCategory: state.choiceCategory,
          session: state.session,
        });
      }
      break;
  }

  // Whatever the host presses, the song waits until the looting box is closed.
  if (next.loot && next.playing) next = { ...next, playing: false };
  if (next === state) return state;
  next = keepTeamEvent(state, next);
  const was = currentPartyItem(state);
  if (was?.loot && state.phase !== "revealed" && command.type !== "changeSource" && currentPartyItem(next)?.token !== was.token) {
    // Paid while the song is still on; once settled, it comes back unchanged.
    const paid = settleOwnCard(state);
    if (paid !== state) return applyPartyCommand(paid, command, options);
  }
  const settled = settleAnswers(state, next);
  // None of these plays or scores a song: one swaps the clip, the others correct or clear the board.
  const unrecorded = command.type === "changeSource" || (command.type === "score" && (command.op === "reset" || command.op === "set"));
  if (unrecorded) return { ...settled, version: state.version + 1 };
  const recorded = recordSession(state, settled);
  return { ...(recorded.phase === "revealed" ? settleOwnCard(recorded) : recorded), version: state.version + 1 };
}

/** Gives the song's owner their bonus while they are up on it, and takes it back when they no longer are. */
function settleOwnCard(state: PartyGameState): PartyGameState {
  const item = currentPartyItem(state);
  if (!item?.loot) return state;
  const { playerId, bonus } = item.loot;
  const held = state.marks[item.token]?.[playerId]?.own;
  const scored = bonus > 0 && sessionPoints(state, playerId) - (held ?? 0) > 0;
  const settled = setMark(state, playerId, "own", scored);
  return settled === state ? state : recordSession(state, settled);
}

function skippable(state: PartyGameState): boolean {
  const item = currentPartyItem(state);
  // A video never reveals, so a vote on one would wait forever.
  return !!item && !item.video && !state.loot && (!state.teamEvent || state.teamEvent.phase === "playing") && !state.skipping && state.phase !== "idle" && !state.summaryVisible;
}

function canSkipDirectly(state: PartyGameState, id: number): boolean {
  return skippable(state) && state.skipGrants.includes(id) && state.scoreboard.players.some((p) => p.id === id && p.phone && p.connected);
}

/** The open vote, counting connected phones only; null when the song cannot be voted off. */
export function skipVote(state: PartyGameState): PartySkipVote | null {
  if (!state.voteSkip || !skippable(state)) return null;
  const voters = state.scoreboard.players.filter((p) => p.phone && p.connected);
  return {
    votes: voters.filter((p) => state.skipVotes.includes(p.id)).map((p) => p.id),
    needed: Math.floor(voters.length / 2) + 1,
  };
}

/** A song voted off plays its last seconds out first, like Skip to end. */
export const SKIP_TAIL_SECONDS = 3;
/** Longer when the vote had passed before the reveal, so there is time to read the answer. */
export const SKIP_REVEAL_SECONDS = 5;

/**
 * Skips to the end of a revealed song once more than half the phones want to;
 * otherwise the same state. `before` is the game a moment ago, which tells a
 * vote that was only waiting for the reveal.
 */
export function settleSkipVote(state: PartyGameState, before: PartyGameState = state, random: () => number = Math.random): PartyGameState {
  const vote = skipVote(state);
  if (state.phase !== "revealed" || !vote || vote.votes.length < vote.needed) return state;
  const waited = before.phase === "guessing";
  const tailSeconds = waited ? SKIP_REVEAL_SECONDS : SKIP_TAIL_SECONDS;
  const { position } = state;
  // Without a playing clip of a known length there is no end to skip to. A lightning round moves on by itself.
  const plays = state.playing && !state.lightning && position?.token === currentPartyItem(state)?.token && position?.playing && !position.blocked && !position.failed;
  const end = songEnd(position);
  if (plays && end !== null && end > tailSeconds) {
    const tail = end - tailSeconds;
    const jump = position!.currentTime < tail ? { seekTo: tail, seekSeq: state.seekSeq + 1 } : {};
    return { ...state, ...jump, skipSeq: state.skipSeq + 1, skipping: true, version: state.version + 1 };
  }
  // The answer has only just come up: the store moves on once it has been seen.
  if (waited) return { ...state, skipSeq: state.skipSeq + 1, skipping: true, version: state.version + 1 };
  // Cleared even on the last song, so hiding its results does not bring them straight back.
  return { ...applyPartyCommand(state, { type: "next" }, { random }), skipVotes: [], skipSeq: state.skipSeq + 1 };
}

/** When a song is revealed, everyone who picked or typed a right answer is marked for it. */
function settleAnswers(before: PartyGameState, after: PartyGameState): PartyGameState {
  const item = currentPartyItem(after);
  if (before.phase === "revealed" || after.phase !== "revealed" || !item) return after;
  if (!after.choices) return after.typingEnabled ? settleTyped(after, item) : after;
  let settled = after;
  for (const id of Object.keys(after.choicePicks)) {
    if (choiceEarned(after, Number(id))) settled = setMark(settled, Number(id), "choice", true);
  }
  return settled;
}

function settleTyped(state: PartyGameState, item: PartyQueueItem): PartyGameState {
  let settled = state;
  const history = state.themeHistory?.token === item.token ? state.themeHistory : null;
  const context = history ? { parents: history.parents, overall: themeNote(history.shows)?.overall } : state.typedContext;
  for (const [id, answer] of Object.entries(state.typed)) {
    const correct = typedFields(state).filter((field) => typedIsRight(field, item.answer, answer[field], context));
    for (const field of correct) {
      if (field === "slot" && !correct.includes("anime")) continue;
      settled = setMark(settled, Number(id), field, true);
    }
  }
  return settled;
}

export function currentPartyItem(state: PartyGameState): PartyQueueItem | null {
  return state.queue[state.index] ?? null;
}

// Revealed songs show every hint; otherwise hints follow the current song's
// reported play time.
function hintElapsed(state: PartyGameState): number {
  if (state.phase === "revealed") return Number.POSITIVE_INFINITY;
  const item = currentPartyItem(state);
  return item && state.position?.token === item.token ? state.position.elapsed : 0;
}

function displayLightning(state: PartyGameState, item: PartyQueueItem | null): PartyDisplayState["lightning"] {
  const round = state.lightning ?? state.live;
  if (!round || item?.video) return null;
  const offset = state.lightning ? 0 : state.live!.offset;
  return {
    mode: round.mode,
    guessSeconds: round.guessSeconds,
    offset,
    hints: item ? lightningHints(item, round.mode, hintElapsed(state) - offset, round.guessSeconds) : null,
  };
}

/**
 * Puts another clip (under a new token, so the display reloads it) on a song
 * in the queue, played ones included. Points already given for it stay with it,
 * and its old status goes with the old token.
 */
function swapQueueClip(state: PartyGameState, index: number, replacement: PartyQueueItem | undefined): PartyGameState {
  if (!replacement || index < 0 || index >= state.queue.length) return state;
  const replaced = state.queue[index]!;
  const { [replaced.token]: held, ...awards } = state.awards;
  const { [replaced.token]: _status, ...clipStatus } = state.clipStatus;
  const queue = [...state.queue];
  queue[index] = inSameEvent(replaced, replacement);
  const current = index === state.index ? { position: null, seekTo: null, skipping: false } : {};
  return {
    ...state,
    ...current,
    queue,
    clipStatus,
    teamEvent: renameAwards(state.teamEvent, replaced.token, replacement.token),
    awards: held ? { ...awards, [replacement.token]: held } : awards,
    marks: moveMarks(state.marks, replaced.token, replacement.token),
    session: renameSessionToken(state.session, replaced.token, replacement.token),
    version: state.version + 1,
  };
}

/** Sets or clears one song's clip status; tokens no longer queued are dropped. */
export function withClipStatus(state: PartyGameState, token: string, status: PartyClipStatus | null): PartyGameState {
  if ((state.clipStatus[token] ?? null) === status) return state;
  const queued = new Set(state.queue.map((item) => item.token));
  const clipStatus: Record<string, PartyClipStatus> = {};
  for (const [key, value] of Object.entries(state.clipStatus)) if (queued.has(key) && key !== token) clipStatus[key] = value;
  if (status && queued.has(token)) clipStatus[token] = status;
  return { ...state, clipStatus, version: state.version + 1 };
}

/** Sets or clears one song's title card scan; tokens no longer queued are dropped. */
export function withSongCensor(state: PartyGameState, token: string, entry: PartySongCensor | null): PartyGameState {
  const queued = new Set(state.queue.map((item) => item.token));
  const censor = Object.fromEntries(Object.entries(state.censor).filter(([key]) => queued.has(key) && key !== token));
  if (entry && queued.has(token)) censor[token] = entry;
  return { ...state, censor, version: state.version + 1 };
}

/** Blurs stay up this long past the last frame a title was seen in, so a slow fade is never shown. */
export const CENSOR_HOLD_SECONDS = 1;

function displayCensor(state: PartyGameState, item: PartyQueueItem | null): PartyDisplayState["censor"] {
  const boxes = item && item.clip.kind === "video" && state.phase === "guessing" ? state.censor[item.token]?.boxes : undefined;
  return boxes?.length ? { blur: state.censorSettings.blur, boxes: boxes.map(({ kind: _kind, ...box }) => ({ ...box, end: box.end + CENSOR_HOLD_SECONDS })) } : null;
}

/** Where a clip plays from, for the host's Switch source label. */
export function clipProvider(clip: PartyClip): PartyClipProvider {
  if (clip.source.type === "local") return "local";
  return isAnimethemesUrl(clip.source.url) ? "animethemes" : "anisongdb";
}

/** Hidden parts are blanked here, so they never reach the display at all. */
export function maskAnswer(answer: PartyAnswer, fields: PartyRevealFields): PartyAnswer {
  return {
    animeTitleEnglish: fields.anime ? answer.animeTitleEnglish : "",
    animeTitleRomaji: fields.anime ? answer.animeTitleRomaji : "",
    animeTitleNative: fields.anime ? answer.animeTitleNative : "",
    songTitle: fields.song ? answer.songTitle : "",
    artistName: fields.artist ? answer.artistName : "",
    themeSlot: fields.slot ? answer.themeSlot : "",
    coverImageUrl: fields.anime ? answer.coverImageUrl : null,
    // Year, studio and tags point straight at the show, so they follow its title.
    facts: fields.anime ? answer.facts : EMPTY_ANSWER_FACTS,
  };
}

function displayAnswer(item: PartyQueueItem, fields: PartyRevealFields): PartyAnswer {
  const masked = maskAnswer(item.answer, fields);
  return { ...masked, coverImageUrl: partyCoverPath("display", item.token, masked.coverImageUrl) };
}

function maskPhoneAnswer(answer: PartyAnswer, fields: PartyRevealFields): PartyPhoneAnswer {
  const masked = maskAnswer(answer, fields);
  return {
    anime: masked.animeTitleEnglish,
    animeRomaji: masked.animeTitleRomaji,
    song: masked.songTitle,
    artist: masked.artistName,
    slot: masked.themeSlot,
    facts: masked.facts,
  };
}

// The list names the show, the song and its slot, so hiding any of those hides it.
function maskHistory(shows: PartyHistoryShow[], { anime, song, slot, artist }: PartyRevealFields): PartyHistoryShow[] | null {
  if (!anime || !song || !slot) return null;
  if (artist) return shows;
  return shows.map((show) => ({ ...show, themes: show.themes.map((theme) => ({ ...theme, artist: "" })) }));
}

function revealedHistory(state: PartyGameState): PartyHistoryShow[] | null {
  const item = currentPartyItem(state);
  if (!item || state.phase !== "revealed" || state.themeHistory?.token !== item.token) return null;
  return maskHistory(state.themeHistory.shows, state.revealFields);
}

function displayShowList(state: PartyGameState): PartyDisplayState["showList"] {
  const shows = state.showList ? revealedHistory(state) : null;
  return shows?.length ? { shows, line: state.showListLine } : null;
}

/** Only once revealed, and only where the opening or ending number itself is shown. */
function revealedNote(state: PartyGameState): PartyThemeNote | null {
  return state.phase === "revealed" && state.revealFields.slot ? currentNote(state) : null;
}

function currentNote(state: PartyGameState): PartyThemeNote | null {
  const item = currentPartyItem(state);
  return item && state.themeHistory?.token === item.token ? themeNote(state.themeHistory.shows) : null;
}

/** Songs a phone may look back at: everything behind the game, and the current one once revealed. */
function playedCount(state: PartyGameState): number {
  return state.index < 0 ? 0 : state.index + (state.phase === "revealed" ? 1 : 0);
}

/** A played song by its number in the phone's log. */
export function playedPartyItem(state: PartyGameState, number: number): PartyQueueItem | null {
  return number >= 1 && number <= playedCount(state) ? (state.queue[number - 1] ?? null) : null;
}

/** What a phone sees when it opens a song in its log: the same facts and list as the host, minus what the host hides. */
export function phoneSongDetail(item: PartyQueueItem, shows: PartyHistoryShow[], fields: PartyRevealFields): { answer: PartyPhoneAnswer; history: PartyHistoryShow[] | null } {
  return { answer: maskPhoneAnswer(item.answer, fields), history: maskHistory(shows, fields) };
}

export function withThemeHistory(state: PartyGameState, token: string, shows: PartyHistoryShow[], parents: string[] = []): PartyGameState {
  if (currentPartyItem(state)?.token !== token) return state;
  return { ...state, themeHistory: { token, shows, parents }, version: state.version + 1 };
}

/** Shows whose openings and endings AMQ mode needs for grading: the song on screen, then the next few. */
export function typingSeriesIds(state: Pick<PartyGameState, "typingEnabled" | "queue" | "index">): number[] {
  if (!state.typingEnabled || state.index < 0) return [];
  const near = state.queue.slice(state.index, state.index + 1 + PARTY_READY_AHEAD);
  return [...new Set(near.flatMap(({ aniListId, video }) => (aniListId === undefined || video ? [] : [aniListId])))];
}

export function withSeriesStatus(state: PartyGameState, aniListId: number, status: PartySeriesStatus): PartyGameState {
  if (state.seriesStatus[aniListId] === status) return state;
  return { ...state, seriesStatus: { ...state.seriesStatus, [aniListId]: status }, version: state.version + 1 };
}

/** Where the song stops, in clip seconds: its own end, or that of the part being played. Null while unknown. */
function songEnd(position: PartyPosition | null): number | null {
  return position?.part?.end ?? (position?.duration || null);
}

/** True once a guessing song has [AUTO_REVEAL_LEAD_SECONDS] or less left and nothing is holding the reveal. */
export function shouldRevealEarly(state: PartyGameState): boolean {
  const position = state.position;
  if (!state.autoAdvance || state.lightning || currentPartyItem(state)?.video || state.phase !== "guessing" || state.buzz.playerId !== null) return false;
  const end = songEnd(position);
  if (!position?.playing || end === null) return false;
  return end - position.currentTime <= AUTO_REVEAL_LEAD_SECONDS;
}

function eventView(state: PartyGameState): TeamEventView | null {
  const { teamEvent, scoreboard, queue, index } = state;
  return teamEvent && teamEventView(teamEvent, scoreboard.teams, scoreboard.players, queue, index);
}

export function toDisplayState(state: PartyGameState, join: PartyJoinInfo | null = null, allTime: PartyAllTime | null = null): PartyDisplayState {
  const item = currentPartyItem(state);
  const showScores = state.teamEvent !== null || state.scoreboard.visible && !(state.scoresOnReveal && item && !item.video && state.phase !== "revealed");
  return {
    version: state.version,
    phase: state.phase,
    item: item
      ? { token: item.token, kind: item.clip.kind, number: state.index + 1, total: state.queue.length, round: state.round }
      : null,
    upcoming: item ? state.queue.slice(state.index + 1, state.index + 1 + PARTY_LOOKAHEAD).map((next) => next.token) : [],
    playing: state.playing,
    startAt: state.startAt,
    seekTo: state.seekTo,
    seekSeq: state.seekSeq,
    skipSeq: state.skipSeq,
    shotSeq: state.shotSeq,
    startFraction: state.startFraction,
    partSeconds: state.partSeconds,
    effects: state.effects,
    lightning: displayLightning(state, item),
    choices: state.choices && state.phase !== "revealed" ? { question: state.choices.question, options: state.choices.options } : null,
    censor: displayCensor(state, item),
    timer: state.timer,
    scoreboard: showScores ? scoreRows(state) : null,
    skipVote: skipVote(state),
    stake: state.stake
      ? { multiplier: state.stake.multiplier, risk: state.stake.risk, player: playerName(state, state.stake.playerId) }
      : null,
    banner: state.banner,
    music: state.music,
    songVolume: state.songVolume,
    theme: state.displayTheme,
    answer: item && state.phase === "revealed" ? displayAnswer(item, state.revealFields) : null,
    themeNote: revealedNote(state),
    lootOwner: revealedOwner(state),
    songArtistColors: state.options.songArtistColors,
    snow: state.options.snow,
    rulesSize: state.options.rulesSize,
    textShadow: state.options.textShadow,
    clearFrom: state.clearFrom,
    bubbles: bubbleLook(state),
    alsoUsed: otherUses(revealedHistory(state)),
    loot: state.loot?.phase ?? null,
    teamEvent: eventView(state),
    showList: displayShowList(state),
    // Always on the idle screen, where people join; the host can hide the
    // small in-game chip.
    join: join && (!item || state.joinInfoVisible) ? join : null,
    // The rules ride on the scoreboard panel, so hiding it (S) hides them too.
    rules: showScores ? state.rules.trim() || null : null,
    ruleColors: showScores && state.rules.trim()
      ? sliceColors(state.ruleColors, state.rules.length - state.rules.trimStart().length, state.rules.trimEnd().length)
      : [],
    buzz: {
      answering: playerName(state, state.buzz.playerId),
      waiting: state.buzz.waiting.map((id) => playerName(state, id)).filter((name) => name !== null),
    },
    // Points in a team event are the team's.
    roundPoints: item && !state.teamEvent ? listRoundPoints(state) : [],
    summary: state.summaryVisible ? buildSummary(state, allTime) : null,
  };
}

/**
 * The results screen: standings, and the songs already behind the game. The
 * current song counts only once revealed, so the screen never shows an answer
 * early.
 */
/** Teams (summed over their members) and unteamed players, best first. */
export function scoreRows(state: PartyGameState): PartyScoreRow[] {
  const { players, teams } = state.scoreboard;
  const { teamEvent } = state;
  if (teamEvent) {
    return teams
      .map((team) => ({ id: -team.id, name: team.name, score: teamScore(teamEvent, team.id), members: players.filter((p) => p.teamId === team.id).map((p) => p.name) }))
      .sort((a, b) => b.score - a.score);
  }
  const rows: PartyScoreRow[] = teams.map((team) => {
    const members = players.filter((p) => p.teamId === team.id);
    const memberRows = members.map((p) => ({ id: p.id, name: p.name, score: p.score })).sort((a, b) => b.score - a.score);
    return { id: -team.id, name: team.name, score: members.reduce((sum, p) => sum + p.score, 0), members: members.map((p) => p.name), memberRows };
  });
  const known = new Set(teams.map((t) => t.id));
  for (const p of players) if (p.teamId === null || !known.has(p.teamId)) rows.push({ id: p.id, name: p.name, score: p.score });
  return rows.sort((a, b) => b.score - a.score);
}

export function buildSummary(state: PartyGameState, allTime: PartyAllTime | null = null): PartySummary {
  const sorted = scoreRows(state);
  const standings = sorted.map((p) => ({
    id: p.id,
    rank: sorted.findIndex((other) => other.score === p.score) + 1,
    name: p.name,
    score: p.score,
    ...(allTime?.scores[p.id] ? { allTime: allTime.scores[p.id] } : {}),
  }));
  const session = currentSession(state);
  const played = session.songs.filter((song) => song.game === session.game).length;
  return { standings, stats: [...funStats(session, state.revealFields, standings), ...(allTime?.stats ?? [])], played };
}

const MARK_ORDER: readonly PartyMark[] = ["anime", "slot", "song", "artist", "choice", "own"];

function listRoundPoints(state: PartyGameState): PartyRoundPoint[] {
  const token = currentPartyItem(state)?.token;
  const marks = (token && state.marks[token]) || {};
  return state.scoreboard.players
    .filter((p) => state.roundPoints[p.id] !== undefined)
    .map((p) => ({ id: p.id, name: p.name, points: state.roundPoints[p.id]!, marks: MARK_ORDER.filter((mark) => marks[p.id]?.[mark] !== undefined) }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}

function earnedBy(state: PartyGameState, playerId: number): PartyPlayerState["earned"] {
  const mine = listRoundPoints(state).find((row) => row.id === playerId);
  return mine ? { points: mine.points, marks: mine.marks } : null;
}

function lootOwner(state: PartyGameState, item: PartyQueueItem): string | null {
  return playerName(state, item.loot?.playerId ?? null);
}

/** Whose card it was, once everyone may know. */
function revealedOwner(state: PartyGameState): string | null {
  const item = currentPartyItem(state);
  return item && state.phase === "revealed" ? lootOwner(state, item) : null;
}

function playerName(state: PartyGameState, id: number | null): string | null {
  return id === null ? null : state.scoreboard.players.find((p) => p.id === id)?.name ?? null;
}

// Built from scratch rather than trimmed from another view, so nothing the
// phone must not see can ride along by accident.
function playerTeamEvent(state: PartyGameState, playerId: number, now: number): PartyPlayerState["teamEvent"] {
  const event = state.teamEvent;
  const view = eventView(state);
  if (!event || !view) return null;
  const teamId = state.scoreboard.players.find((p) => p.id === playerId)?.teamId ?? null;
  const naming = event.namingUntil !== null && teamId !== null && event.captains[teamId] === playerId;
  const left = (until: number) => Math.max(0, until - now);
  return { ...view, teamId, drawMs: left(event.drawUntil), namingMs: naming ? left(event.namingUntil!) : null };
}

export function toPlayerState(state: PartyGameState, playerId: number, now = Date.now()): PartyPlayerState {
  const item = currentPartyItem(state);
  const me = state.scoreboard.players.find((p) => p.id === playerId);
  const skip = skipVote(state);
  return {
    version: state.version,
    me: me ? { id: me.id, name: me.name, score: me.score } : null,
    phase: state.phase,
    loot: state.loot?.phase ?? null,
    teamEvent: playerTeamEvent(state, playerId, now),
    song: item ? { number: state.index + 1, total: state.queue.length, video: item.video ? item.answer.animeTitleEnglish : null } : null,
    skipVote: canSkipDirectly(state, playerId) ? { direct: true, voted: false, votes: 0, needed: 1 } : skip && { voted: skip.votes.includes(playerId), votes: skip.votes.length, needed: skip.needed },
    earned: item ? earnedBy(state, playerId) : null,
    buzzer: {
      enabled: state.buzzerEnabled,
      canBuzz: canBuzz(state, playerId),
      answering: playerName(state, state.buzz.playerId),
      answeringIsMe: state.buzz.playerId === playerId,
      place: state.buzz.waiting.includes(playerId) ? state.buzz.waiting.indexOf(playerId) + 1 : null,
      lockedOut: lockReason(state, playerId) !== null,
      lockReason: lockReason(state, playerId),
      cooldownMs: Math.max(0, (state.buzzCooldowns[playerId] ?? 0) - now),
      winner: playerName(state, state.buzz.winnerId),
    },
    typing: playerTyping(state, playerId),
    choices: state.choices
      ? {
          question: state.choices.question,
          options: state.choices.options,
          guess: state.choices.guess,
          picked: state.choicePicks[playerId] ?? null,
          correct: item && state.phase === "revealed" ? state.choices.correct : null,
          right:
            item && state.phase === "revealed" && state.choicePicks[playerId] !== undefined
              ? choiceEarned(state, playerId) !== null
              : null,
          result: item && state.phase === "revealed" ? (choiceEarned(state, playerId)?.kind ?? null) : null,
          scoring: numberScoring(state, playerId),
        }
      : null,
    answer:
      item && state.phase === "revealed"
        ? maskPhoneAnswer(item.answer, state.revealFields)
        : null,
    themeNote: revealedNote(state),
    lootOwner: revealedOwner(state),
    themeHistory: revealedHistory(state),
    log: buildPhoneLog(state, playerId),
    over: state.summaryVisible ? finish(state, me) : null,
  };
}

/** How the game went for one player, or for their team. */
function finish(state: PartyGameState, me: PartyPlayer | undefined): PartyPlayerState["over"] {
  const { standings } = buildSummary(state);
  const team = state.scoreboard.teams.find((t) => t.id === me?.teamId);
  const mine = me && standings.find((row) => row.id === (team ? -team.id : me.id));
  // First place means nothing when nobody has a point.
  const ranked = (standings[0]?.score ?? 0) > 0;
  return { place: mine && ranked ? mine.rank : null, of: standings.length, score: mine?.score ?? 0, team: team?.name ?? null };
}

/** A player's phone for the host to look at; with nobody to show, a sample player who has just joined. */
export function toPhonePreview(state: PartyGameState, playerId: number): PartyPlayerState {
  if (state.scoreboard.players.some((p) => p.id === playerId)) return toPlayerState(state, playerId);
  const sample: PartyPlayer = { id: 0, name: "Player", score: 0, phone: false, connected: false, teamId: null };
  return toPlayerState({ ...state, scoreboard: { ...state.scoreboard, players: [...state.scoreboard.players, sample] } }, 0);
}

function numberScoring(state: PartyGameState, playerId: number): NumberPoints | null {
  if (!state.choices || isNameCategory(state.choices.category)) return null;
  const { exact, closest, near, within } = state.points.numbers[state.choices.category];
  const worth = (points: number) => pointsFor(state, playerId, points);
  return { exact: worth(exact), closest: worth(closest), near: worth(near), within };
}

// A queue this short says too much about the song playing, so both openings and
// endings stay on offer.
const TELLTALE_QUEUE = 5;

/** What the filters let through, plus anything the host queued by hand. */
function playableSlotTypes(state: PartyGameState): ThemeType[] {
  const queued = state.queue.map((item) => typeOfSlot(item.answer.themeSlot));
  const filtered = state.endless?.themeTypes;
  const base = filtered ?? (state.queue.length < TELLTALE_QUEUE ? ["OP", "ED"] : []);
  return THEME_TYPES.filter((type) => base.includes(type) || queued.includes(type));
}

function playerTyping(state: PartyGameState, playerId: number): PartyPlayerState["typing"] {
  const item = currentPartyItem(state);
  const slotTypes = playableSlotTypes(state);
  // When only inserts can play there is nothing to tell apart.
  const fields = typedFields(state).filter((id) => id !== "slot" || slotTypes.some((type) => type !== "IN"));
  if (!state.typingEnabled || !item || item.video || !fields.length || state.choices || state.choicesLoading) return null;
  return {
    fields: fields.map((id) => ({ id, points: pointsFor(state, playerId, state.points.answers[id]) })),
    slotTypes,
    saved: state.typed[playerId] ?? null,
    ready: state.typedReady.includes(playerId),
    results: state.phase === "revealed" ? (state.marks[item.token]?.[playerId] ?? {}) : null,
  };
}

function buildPhoneLog(state: PartyGameState, playerId: number): PartyPlayerState["log"] {
  const scorers = songScorers(currentSession(state));
  return state.queue
    .slice(0, playedCount(state))
    .map((item, i) => {
      const masked = maskPhoneAnswer(item.answer, state.revealFields);
      return { number: i + 1, anime: masked.anime, song: masked.song, artist: masked.artist, scored: (state.awards[item.token] ?? []).includes(playerId), scorers: scorers.get(item.token) ?? [] };
    })
    .reverse();
}

function hostTeamEvent(state: PartyGameState): PartyHostState["teamEvent"] {
  const view = eventView(state);
  if (!view || !state.teamEvent) return null;
  return { ...view, error: state.teamEvent.songs.error, marks: teamSongMarks(state.teamEvent, currentPartyItem(state)?.token ?? null) };
}

export function toHostState(state: PartyGameState): PartyHostState {
  const item = currentPartyItem(state);
  return {
    version: state.version,
    phase: state.phase,
    index: state.index,
    round: state.round,
    playing: state.playing,
    queue: state.queue.map((item) => ({
      cardId: item.cardId,
      artistId: item.artistId ?? null,
      kind: item.clip.kind,
      origin: item.clip.source.type === "local" ? "local" : "stream",
      manual: item.manual === true,
      effects: item.effects ?? null,
      effectsFrom: item.effectsFrom ?? null,
      status: state.clipStatus[item.token] ?? null,
      history: item.aniListId === undefined ? "ready" : (state.seriesStatus[item.aniListId] ?? null),
      censor: state.censor[item.token] ?? null,
      provider: clipProvider(item.clip),
      canSwap: item.aniListId !== undefined,
      aniListId: item.aniListId ?? null,
      video: item.video !== undefined,
      lootOwner: lootOwner(state, item),
      specialRound: item.teamEvent !== undefined ? "team" : item.loot ? "loot" : null,
      answer: { ...item.answer, coverImageUrl: partyCoverPath("host", item.token, item.answer.coverImageUrl) },
    })),
    position: state.position,
    effects: state.effects,
    bubbles: bubbleLook(state),
    nextEffects: state.nextEffects,
    keptEffects: state.keptEffects,
    themeHistory: item && state.themeHistory?.token === item.token ? state.themeHistory.shows : null,
    themeNote: currentNote(state),
    lightning: state.lightning,
    live: state.live,
    choices: state.choices,
    choiceCategory: state.choiceCategory,
    choicesLoading: state.choicesLoading,
    choicePicks: state.choicePicks,
    stake: state.stake,
    timer: state.timer,
    scoreboard: state.scoreboard,
    banner: state.banner,
    music: state.music,
    songVolume: state.songVolume,
    joinInfoVisible: state.joinInfoVisible,
    rules: state.rules,
    ruleColors: state.ruleColors,
    buzzerEnabled: state.buzzerEnabled,
    typingEnabled: state.typingEnabled,
    typed: state.typed,
    typedReady: state.typedReady,
    points: state.points,
    choiceWorth: state.choices ? Object.fromEntries(state.scoreboard.players.map((p) => [p.id, choiceWorth(state, p.id)])) : {},
    marks: (item && state.marks[item.token]) || {},
    endless: state.endless,
    revealFields: state.revealFields,
    autoAdvance: state.autoAdvance,
    scoresOnReveal: state.scoresOnReveal,
    showList: state.showList,
    showListLine: state.showListLine,
    voteSkip: state.voteSkip,
    skipVote: skipVote(state),
    options: state.options,
    displayTheme: state.displayTheme,
    censorSettings: state.censorSettings,
    buzz: state.buzz,
    buzzLocks: state.scoreboard.players.filter((p) => manuallyLocked(state, p.id)).map((p) => p.id),
    buzzHolds: state.heldLocks,
    buzzedRight: state.buzzedRight,
    skipGrants: state.skipGrants,
    coolingDown: Object.keys(state.buzzCooldowns).map(Number),
    roundPoints: item ? listRoundPoints(state) : [],
    summaryVisible: state.summaryVisible,
    loot: state.loot,
    teamEvent: hostTeamEvent(state),
    sessionSongs: state.session.songs.length,
    currentToken: currentPartyItem(state)?.token ?? null,
  };
}

export type LightningStep = "reveal" | "next" | "stop";

/**
 * What a running lightning round should do now, judged from the display's
 * latest report for the current song. Paused or stale reports never act.
 */
export function lightningStep(state: PartyGameState): LightningStep | null {
  const { lightning, position } = state;
  const item = currentPartyItem(state);
  if (!lightning || !item || item.video || !position || position.token !== item.token || !state.playing || !position.playing || position.blocked) return null;

  if (state.phase === "guessing") {
    return position.elapsed >= lightning.guessSeconds ? "reveal" : null;
  }
  if (state.phase === "revealed") {
    const revealedAt = state.revealedAtElapsed ?? lightning.guessSeconds;
    if (position.elapsed < revealedAt + lightning.revealSeconds) return null;
    return state.index < state.queue.length - 1 ? "next" : "stop";
  }
  return null;
}
