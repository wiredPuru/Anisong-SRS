import type { RuleColor } from "#shared/partyRules";
import type { TeamEventView } from "~/utils/partyTeamEvent";
import type { PartyMark } from "~/utils/partyMarks";
import type { PartyBubbles, PartyThemeNote } from "~/utils/partyOptions";
import type { PartyDisplayTheme } from "~/utils/partyThemes";
import type { PartyLootPhase } from "./usePartyPlayer";
export type PartyPhase = "idle" | "guessing" | "revealed";
export type PartyPicture = "video" | "blackout" | "cover" | "bubbles" | "music";
export type PartyLightningMode = "regular" | "blind" | "peek" | "cover" | "clues" | "tags" | "title";
export type PartyHints =
  | { kind: "clues"; items: { label: string; value: string }[] }
  | { kind: "tags"; items: string[] }
  | { kind: "title"; masked: string }
  | null;

// Hand-kept copy of the server's PartyEffects (server/utils/partyGame.ts).

export interface PartyEffects {
  blur: number;
  pixelate: number;
  decay: boolean;
  decaySeconds: number;
  muted: boolean;
  picture: PartyPicture;
  random?: boolean;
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

// Client copy of server/utils/partyAnswerFacts.ts's PartyAnswerFacts.
export interface PartyAnswerFacts {
  year: number | null;
  season: string | null;
  format: string | null;
  studios: string[];
  averageScore: number | null;
  tags: string[];
}

// Client copy of server/utils/partyThemeHistory.ts's shapes.
export interface PartyThemeVersion {
  version: number | null;
  episodes: string | null;
}
export interface PartyHistoryTheme {
  slot: string;
  song: string;
  artist: string;
  versions: PartyThemeVersion[];
  match: "playing" | "same" | null;
  slotMatters: boolean;
  /** Study and Listen only: whether the song is in the library, and downloaded. */
  library?: "saved" | "linked" | null;
}
export interface PartyHistoryShow {
  aniListId: number | null;
  title: string;
  year: number | null;
  current: boolean;
  themes: PartyHistoryTheme[];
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
  phone: boolean;
  connected: boolean;
  teamId: number | null;
}
export interface PartySkipVote {
  votes: number[];
  needed: number;
}
export interface PartyScoreRow {
  id: number;
  name: string;
  score: number;
  members?: string[];
  memberRows?: { id: number; name: string; score: number }[];
}
export interface PartyRoundPoint {
  id: number;
  name: string;
  points: number;
  marks: PartyMark[];
}
export interface PartyFunStat {
  id: string;
  title: string;
  winner: string;
  detail: string;
}
export interface PartySummary {
  standings: { id: number; rank: number; name: string; score: number; allTime?: { sessions: number; points: number } }[];
  stats: PartyFunStat[];
  played: number;
}
export interface PartyJoinInfo {
  urls: string[];
}
export interface PartyBanner {
  text: string;
  shownAt: number;
}
export interface PartyMusic {
  enabled: boolean;
  volume: number;
}

/** Where a clip shows its own title: clip seconds, and fractions of the picture. */
export interface PartyCensorArea {
  start: number;
  end: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PartyDisplayState {
  version: number;
  phase: PartyPhase;
  item: { token: string; kind: "video" | "audio"; number: number; total: number; round: number } | null;
  upcoming: string[];
  playing: boolean;
  startAt: number;
  seekTo: number | null;
  seekSeq: number;
  skipSeq: number;
  shotSeq: number;
  startFraction: number;
  partSeconds: number | null;
  effects: PartyEffects;
  lightning: { mode: PartyLightningMode; guessSeconds: number; offset: number; hints: PartyHints } | null;
  choices: { question: string; options: string[] } | null;
  censor: { blur: number; boxes: PartyCensorArea[] } | null;
  stake: { multiplier: number; risk: boolean; player: string | null } | null;
  timer: PartyTimer | null;
  scoreboard: PartyScoreRow[] | null;
  skipVote: PartySkipVote | null;
  banner: PartyBanner | null;
  music: PartyMusic;
  songVolume: number;
  theme: PartyDisplayTheme;
  answer: PartyAnswer | null;
  themeNote: PartyThemeNote | null;
  /** Who looted the song; null until the reveal. */
  lootOwner: string | null;
  songArtistColors: boolean;
  snow: boolean;
  rulesSize: number;
  textShadow: number;
  /** Seconds into the song that "Clear over" counts from. */
  clearFrom: number;
  bubbles: PartyBubbles;
  alsoUsed: PartyHistoryShow[];
  showList: { shows: PartyHistoryShow[]; line: number } | null;
  loot: PartyLootPhase | null;
  teamEvent: TeamEventView | null;
  join: PartyJoinInfo | null;
  rules: string | null;
  ruleColors: RuleColor[];
  buzz: { answering: string | null; waiting: string[] };
  roundPoints: PartyRoundPoint[];
  summary: PartySummary | null;
}

export interface PartyPositionReport {
  token: string;
  currentTime: number;
  duration: number | null;
  playing: boolean;
  blocked: boolean;
  elapsed: number;
  ended?: boolean;
  failed?: boolean;
  part?: { start: number; end: number };
}

const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 10000;

/** Follows the party server's display stream; the page never decides what plays. */
export function usePartyDisplay() {
  const state = ref<PartyDisplayState | null>(null);
  const connected = ref(false);

  let source: EventSource | null = null;
  let retryMs = RETRY_MIN_MS;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let stopWatching = () => {};
  // A restarted server counts versions from 0 again, so the first message on
  // each connection is taken as-is; later ones must not go backwards.
  let freshConnection = true;

  function connect() {
    if (retryTimer) clearTimeout(retryTimer);
    stopWatching();
    source?.close();
    source = new EventSource("/api/party/display/stream");
    stopWatching = watchStream(source, connect);
    freshConnection = true;
    source.onopen = () => {
      // EventSource also opens again by itself, maybe to a restarted server.
      freshConnection = true;
      connected.value = true;
      retryMs = RETRY_MIN_MS;
    };
    source.onmessage = (message) => {
      let next: PartyDisplayState;
      try {
        next = JSON.parse(message.data) as PartyDisplayState;
      } catch {
        return;
      }
      if (!freshConnection && state.value && next.version < state.value.version) return;
      freshConnection = false;
      state.value = next;
    };
    source.onerror = () => {
      connected.value = false;
      // EventSource retries a dropped connection itself; it gives up only
      // once closed, which is when this takes over, backing off to 10s.
      if (source?.readyState !== EventSource.CLOSED) return;
      stopWatching();
      retryTimer = setTimeout(connect, retryMs);
      retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
    };
  }

  function disconnect() {
    if (retryTimer) clearTimeout(retryTimer);
    stopWatching();
    source?.close();
    source = null;
    connected.value = false;
  }

  // Names this page, so the server follows one display when several are open.
  const display = Math.random().toString(36).slice(2);

  async function reportPosition(report: PartyPositionReport) {
    const visible = document.visibilityState === "visible";
    await $fetch("/api/party/display/position", { method: "POST", body: { ...report, display, visible } }).catch(() => {});
  }

  onBeforeUnmount(disconnect);

  return { state, connected, connect, reportPosition };
}
