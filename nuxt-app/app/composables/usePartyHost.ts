import type { RuleColor } from "#shared/partyRules";
import type { SongPopularity } from "~/utils/endlessPresets";
import type { PartyDifficulties, PartyEndlessTier } from "~/utils/endlessDifficulties";
import type { ChoiceCategory } from "~/utils/partyChoiceCategories";
import type { PartyMark, PartyMarks, PartyPoints, TypedAnswer } from "~/utils/partyMarks";
import type { PartyBubbles, PartyOptions, PartyThemeNote } from "~/utils/partyOptions";
import type { PartyDisplayTheme } from "~/utils/partyThemes";
import type { TeamEventView } from "~/utils/partyTeamEvent";
import type { PartyScanLevel } from "~/utils/scanLevels";
import type {
  PartyAnswer,
  PartyBanner,
  PartyCensorArea,
  PartyEffects,
  PartyLightningMode,
  PartyMusic,
  PartyPhase,
  PartyPlayer,
  PartyPositionReport,
  PartyTimer,
} from "./usePartyDisplay";
import type { PartyLootPhase, PartyNumberGuess } from "./usePartyPlayer";

export interface PartyLootStatus {
  phase: PartyLootPhase;
  wanted: number;
  found: number;
  carry: number;
  seconds: number;
  endsAt: number | null;
  error: string | null;
}

export type PartySeriesStatus = "loading" | "ready" | "partial";
export type PartyClipStatus = "ready" | "fetching" | "failed" | "noSource";
export type PartyClipProvider = "local" | "anisongdb" | "animethemes";

export interface PartyEndless {
  /** A weight per ticked difficulty; null is Random. */
  difficulties: PartyDifficulties;
  downloadedOnly: boolean;
  popularity: SongPopularity;
  popularityNote?: "loading" | "unavailable" | "none" | null;
  outsideLibrary: boolean;
  scope: { type: "all" } | { type: "created"; id: number };
  filtered: boolean;
  catalogNote?: PartyCatalogNote | null;
  dryTiers?: PartyEndlessTier[];
  themeTypes?: ("OP" | "ED" | "IN")[];
}

export interface PartyCatalogNote {
  notApplied: string[];
  unknownLabels: string[];
  noMatch: boolean;
  rankingUnavailable: boolean;
  /** Songs matching the filters, once every match is known; null while more may exist. */
  matching: number | null;
  /** Every matching song has been in the queue. */
  usedUp: boolean;
}

export interface PartyChoices {
  category: ChoiceCategory;
  question: string;
  options: string[];
  correct: number;
  guess: PartyNumberGuess | null;
  source: "claude" | "library" | null;
}

export interface PartyRevealFields {
  anime: boolean;
  artist: boolean;
  song: boolean;
  slot: boolean;
}

export interface PartyStake {
  multiplier: number;
  risk: boolean;
  playerId: number | null;
}

export interface PartyCensorBox extends PartyCensorArea {
  kind: "anime" | "song" | "artist";
}

export interface PartySongCensor {
  status: "queued" | "scanning" | "ready" | "failed";
  key: string;
  boxes: PartyCensorBox[];
  scannedAt: number | null;
  error: string | null;
  manual?: boolean;
}

export interface PartyCensorSettings {
  auto: boolean;
  blur: number;
  model: "haiku" | "sonnet" | "opus";
  levels: PartyScanLevel[];
}

export interface PartyLive {
  mode: Exclude<PartyLightningMode, "regular">;
  guessSeconds: number;
  offset: number;
}

export interface PartyLightning {
  mode: PartyLightningMode;
  guessSeconds: number;
  revealSeconds: number;
}

// Hand-kept copy of the server's PartyHostState (server/utils/partyGame.ts).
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
    manual: boolean;
    effects: PartyEffects | null;
    effectsFrom: "host" | "auto" | null;
    status: PartyClipStatus | null;
    history: PartySeriesStatus | null;
    censor: PartySongCensor | null;
    provider: PartyClipProvider;
    canSwap: boolean;
    aniListId: number | null;
    video: boolean;
    /** Who looted this song, for the host only until the reveal. */
    lootOwner: string | null;
    /** The special round it is played in, if any. */
    specialRound: "loot" | "team" | null;
    answer: PartyAnswer;
  }[];
  position: PartyPositionReport | null;
  effects: PartyEffects;
  bubbles: PartyBubbles;
  nextEffects: PartyEffects | null;
  keptEffects: PartyEffects | null;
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
  scoreboard: { players: PartyPlayer[]; teams: { id: number; name: string }[]; nextTeamId: number; visible: boolean };
  banner: PartyBanner | null;
  music: PartyMusic;
  songVolume: number;
  joinInfoVisible: boolean;
  rules: string;
  ruleColors: RuleColor[];
  buzzerEnabled: boolean;
  typingEnabled: boolean;
  typed: Record<number, TypedAnswer>;
  typedReady: number[];
  points: PartyPoints;
  /** What marking each player right for the open question gives, before any stake. */
  choiceWorth: Record<number, number>;
  marks: Record<number, PartyMarks>;
  endless: PartyEndless | null;
  revealFields: PartyRevealFields;
  autoAdvance: boolean;
  scoresOnReveal: boolean;
  showList: boolean;
  showListLine: number;
  voteSkip: boolean;
  skipVote: { votes: number[]; needed: number } | null;
  options: PartyOptions;
  displayTheme: PartyDisplayTheme;
  censorSettings: PartyCensorSettings;
  buzz: { playerId: number | null; waiting: number[]; lockedOut: number[]; winnerId: number | null };
  coolingDown: number[];
  buzzLocks: number[];
  buzzHolds: number[];
  buzzedRight: number[];
  skipGrants: number[];
  roundPoints: PartyRoundPoint[];
  summaryVisible: boolean;
  loot: PartyLootStatus | null;
  /** `marks` is what each team was marked right for on this song, by team id. */
  teamEvent: (TeamEventView & { error: string | null; marks: Record<number, PartyMarks> }) | null;
  /** Songs in the session log, for the export. */
  sessionSongs: number;
  currentToken: string | null;
  onlineUrl: string | null;
  tunnel: { status: "off" | "starting" | "on"; own: boolean; error: string | null; domain: string | null };
}

export type PartyHostCommand =
  | { type: "play" }
  | { type: "pause" }
  | { type: "seek"; seconds: number; skip?: boolean }
  | { type: "next" }
  | { type: "previous" }
  | { type: "reveal" }
  | { type: "newRound" }
  | { type: "clear" }
  | { type: "jump"; index: number }
  | { type: "effects"; target: "current" | "next"; effects: PartyEffects | null; once?: boolean }
  | { type: "effectsKeep"; effects: PartyEffects | null }
  | { type: "lightning"; config: PartyLightning | null }
  | { type: "live"; config: { mode: PartyLive["mode"]; guessSeconds: number } | null }
  | { type: "choices"; enabled: boolean; category?: ChoiceCategory }
  | { type: "stake"; config: PartyStake | null }
  | { type: "rules"; text: string; colors?: RuleColor[] }
  | { type: "endless"; config: PartyEndless | null; filters?: string }
  | { type: "endlessDownloaded"; enabled: boolean }
  | { type: "options"; options: PartyOptions }
  | { type: "bubbleLook"; bubbles: PartyBubbles }
  | { type: "queueClear" }
  | { type: "revealFields"; fields: PartyRevealFields }
  | { type: "autoAdvance"; enabled: boolean }
  | { type: "scoresOnReveal"; enabled: boolean }
  | { type: "voteSkip"; enabled: boolean }
  | { type: "loadHistory"; token: string }
  | { type: "showList"; enabled: boolean }
  | { type: "showListScroll"; token: string; line: number }
  | { type: "displayTheme"; theme: PartyDisplayTheme }
  | { type: "censorSettings"; settings: PartyCensorSettings }
  | { type: "censorScan"; index: number }
  | { type: "censorRemove"; index: number; box?: number }
  | { type: "queueReroll"; index: number }
  | { type: "queueShuffle" }
  | { type: "queueRetry"; index: number }
  | { type: "queueSwapSource"; index: number }
  | { type: "changeSource" }
  | { type: "timer"; seconds: number; autoReveal: boolean }
  | { type: "timerStop" }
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
  | { type: "score"; op: "assign"; id: number; teamId: number | null }
  | { type: "score"; op: "teamRename"; id: number; name: string }
  | { type: "teamEvent"; op: "end" | "continue" }
  | { type: "banner"; text: string | null }
  | { type: "music"; enabled: boolean; volume: number }
  | { type: "songVolume"; volume: number }
  | { type: "joinInfo"; visible: boolean }
  | { type: "buzzer"; enabled: boolean }
  | { type: "buzzLock"; id?: number; hold?: boolean }
  | { type: "skipGrant"; id: number; enabled: boolean }
  | { type: "buzzReset"; id?: number }
  | { type: "typing"; enabled: boolean }
  | { type: "points"; points: PartyPoints }
  | { type: "queueRemove"; index: number }
  | { type: "queueMove"; from: number; to: number }
  | { type: "queueEffects"; index: number; effects: PartyEffects | null }
  | { type: "summary"; visible: boolean };

const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 10000;

/** The host's live view of the game, plus a way to send it commands. */
export function usePartyHost() {
  const state = ref<PartyHostState | null>(null);
  const connected = ref(false);
  const sessionLost = ref(false);
  const commandError = ref<string | null>(null);

  let source: EventSource | null = null;
  let retryMs = RETRY_MIN_MS;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let stopWatching = () => {};

  async function sessionStillValid(): Promise<boolean> {
    try {
      await $fetch("/api/party/host/ping");
      return true;
    } catch (err) {
      return (err as { statusCode?: number }).statusCode !== 401;
    }
  }

  function connect() {
    if (retryTimer) clearTimeout(retryTimer);
    stopWatching();
    source?.close();
    source = new EventSource("/api/party/host/stream");
    stopWatching = watchStream(source, connect);
    source.onopen = () => {
      connected.value = true;
      retryMs = RETRY_MIN_MS;
    };
    source.onmessage = (message) => {
      try {
        state.value = JSON.parse(message.data) as PartyHostState;
      } catch {
        // A malformed frame is skipped; the next change resends everything.
      }
    };
    source.onerror = async () => {
      connected.value = false;
      if (source?.readyState !== EventSource.CLOSED) return;
      stopWatching();
      // A stream that closes for good is usually an expired login (the
      // server restarted, or the password changed).
      if (!(await sessionStillValid())) {
        sessionLost.value = true;
        return;
      }
      retryTimer = setTimeout(connect, retryMs);
      retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
    };
  }

  async function send(command: PartyHostCommand) {
    commandError.value = null;
    // Play/Pause flips on the tap; the stream's next frame confirms it, and a
    // failed send puts it back.
    const toggle = command.type === "play" || command.type === "pause";
    const before = state.value?.playing;
    if (toggle && state.value) state.value = { ...state.value, playing: command.type === "play" };
    try {
      await $fetch("/api/party/host/command", { method: "POST", body: command });
    } catch (err) {
      if (toggle && state.value && before !== undefined) state.value = { ...state.value, playing: before };
      if ((err as { statusCode?: number }).statusCode === 401) sessionLost.value = true;
      else commandError.value = extractErrorMessage(err, "That command didn't go through.");
    }
  }

  onMounted(connect);
  onBeforeUnmount(() => {
    if (retryTimer) clearTimeout(retryTimer);
    stopWatching();
    source?.close();
  });

  return { state, connected, sessionLost, commandError, send };
}
