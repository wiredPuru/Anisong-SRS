import type { PartyClock } from "~/utils/partySongClock";
import type { NumberPoints, PartyMark, PartyMarks, TypedAnswer, TypedField } from "~/utils/partyMarks";
import type { PartyThemeNote } from "~/utils/partyOptions";
import type { TeamEventView } from "~/utils/partyTeamEvent";
import type { LootBox, LootSync } from "./usePartyLootWalk";
import type { PartyAnswerFacts, PartyHistoryShow, PartyRoundPoint } from "./usePartyDisplay";

export interface PartyNumberGuess {
  min: number;
  max: number;
  start: number;
}

// Hand-kept copy of the server's PartyPlayerState (server/utils/partyGame.ts).
export interface PartyPhoneAnswer {
  anime: string;
  animeRomaji: string;
  song: string;
  artist: string;
  slot: string;
  facts: PartyAnswerFacts;
}
export interface PartyLogEntry {
  number: number;
  anime: string;
  song: string;
  artist: string;
  scored: boolean;
  scorers: PartySongScorer[];
}

export interface PartySongScorer {
  id: number;
  name: string;
  points: number;
  parts: { mark: PartyMark | "wrongBuzz" | "other"; points: number }[];
}

export type PartyLootPhase = "preparing" | "ready" | "looting" | "over";

export interface PartyPlayerState {
  version: number;
  me: { id: number; name: string; score: number } | null;
  phase: "idle" | "guessing" | "revealed";
  loot: PartyLootPhase | null;
  /** Times are what is left, since a phone's clock can be off. */
  teamEvent: (TeamEventView & { teamId: number | null; drawMs: number; namingMs: number | null }) | null;
  song: { number: number; total: number; video: string | null } | null;
  skipVote: { direct?: boolean; voted: boolean; votes: number; needed: number } | null;
  earned: Pick<PartyRoundPoint, "points" | "marks"> | null;
  choices: { question: string; options: string[]; guess: PartyNumberGuess | null; picked: number | null; correct: number | null; right: boolean | null; result: "exact" | "closest" | "near" | null; scoring: NumberPoints | null } | null;
  typing: { fields: { id: TypedField; points: number }[]; slotTypes: ("OP" | "ED" | "IN")[]; saved: TypedAnswer | null; ready: boolean; results: PartyMarks | null } | null;
  buzzer: {
    enabled: boolean;
    canBuzz: boolean;
    answering: string | null;
    answeringIsMe: boolean;
    place: number | null;
    lockedOut: boolean;
    lockReason: "host" | "right" | "wrong" | null;
    cooldownMs: number;
    winner: string | null;
  };
  answer: PartyPhoneAnswer | null;
  themeNote: PartyThemeNote | null;
  /** Who looted the song; null until the reveal. */
  lootOwner: string | null;
  themeHistory: PartyHistoryShow[] | null;
  log: PartyLogEntry[];
  over: { place: number | null; of: number; score: number; team: string | null } | null;
}

export type PartyPlayerView = "checking" | "join" | "joined" | "kicked" | "banned";

const NAME_KEY = "gaqParty:playerName";
const RETRY_MIN_MS = 1000;
const RETRY_MAX_MS = 10000;
// The stream sends the game as soon as it opens, so silence this long means
// something between here and the host is holding it back.
const STREAM_SILENT_MS = 2500;
const POLL_MS = 1000;
// The host plays against phones that hear at once, and the server is this computer.
const SEAT_POLL_MS = 300;
const POLL_TIMEOUT_MS = 8000;

function readStoredName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

function storeName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // The name is only a convenience for the next join.
  }
}

const API_KEY = Symbol("partyPlayerApi") as InjectionKey<(route: string) => string>;
const ownApi = (route: string) => `/api/party/player/${route}`;

/** Where this phone's requests go, for the parts of it that ask for something themselves. */
export const usePartyPlayerApi = () => inject(API_KEY, ownApi);

/**
 * A phone's side of the party: joining, then following the player stream.
 * `seat` is a player the host plays from Phone view, already joined there;
 * with `ask`, it asks for the game rather than holding a connection open.
 */
export function usePartyPlayer(seat: { id: number; ask: boolean } | null = null) {
  const api = (route: string) => (seat ? `${ownApi(route)}?as=${seat.id}` : ownApi(route));
  provide(API_KEY, api);
  const view = ref<PartyPlayerView>("checking");
  const state = ref<PartyPlayerState | null>(null);
  const clock = ref<PartyClock | null>(null);
  const connected = ref(false);
  // Why the phone is back at the join form, when it did not choose to be.
  const notice = ref<string | null>(null);
  const savedName = ref("");

  let source: EventSource | null = null;
  let retryMs = RETRY_MIN_MS;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let freshConnection = true;
  let stopWatching = () => {};
  let silentTimer: ReturnType<typeof setTimeout> | null = null;
  // Set once the stream proves silent, and kept until the page is reloaded.
  let polling = seat?.ask ?? false;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  // Goes up whenever the connection is replaced, so a late answer is ignored.
  let pollRun = 0;

  function closeStream() {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    if (silentTimer) clearTimeout(silentTimer);
    silentTimer = null;
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = null;
    pollRun += 1;
    stopWatching();
    source?.close();
    source = null;
    connected.value = false;
  }

  function backToJoin(message: string | null) {
    closeStream();
    state.value = null;
    notice.value = message;
    view.value = "join";
  }

  // The door answers 403 to a banned address on every route; there is no
  // form to offer, since another join from here would be refused too.
  function enterBanned() {
    closeStream();
    state.value = null;
    notice.value = null;
    view.value = "banned";
  }

  function enterKicked() {
    closeStream();
    state.value = null;
    view.value = "kicked";
  }

  function receive(next: PartyPlayerState) {
    if (!freshConnection && state.value && next.version < state.value.version) return;
    freshConnection = false;
    state.value = next;
  }

  function startPolling() {
    closeStream();
    polling = true;
    freshConnection = true;
    void poll();
  }

  async function poll(): Promise<void> {
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = null;
    const run = ++pollRun;
    try {
      const { clock: time, ...next } = await $fetch<PartyPlayerState & { clock: PartyClock | null }>(api("state"), { timeout: POLL_TIMEOUT_MS, retry: 0 });
      if (run !== pollRun) return;
      receive(next);
      clock.value = time;
      connected.value = true;
    } catch (err) {
      if (run !== pollRun) return;
      connected.value = false;
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 410) return enterKicked();
      if (status === 403) return enterBanned();
      if (status === 401) return backToJoin("You are no longer in the game. Join again to keep playing.");
    }
    pollTimer = setTimeout(() => void poll(), seat ? SEAT_POLL_MS : POLL_MS);
  }

  // After a tap, or on coming back to the page, show the result without the wait.
  function pollSoon() {
    if (polling && view.value === "joined") void poll();
  }

  function onVisible() {
    if (document.visibilityState === "visible") pollSoon();
  }

  function watchForSilence() {
    if (silentTimer) clearTimeout(silentTimer);
    silentTimer = setTimeout(startPolling, STREAM_SILENT_MS);
  }

  function connect() {
    if (polling) startPolling();
    else openStream();
  }

  function openStream() {
    closeStream();
    watchForSilence();
    source = new EventSource(api("stream"));
    stopWatching = watchStream(source, () => void resume());
    freshConnection = true;
    source.onopen = () => {
      // EventSource also opens again by itself, maybe to a restarted server.
      freshConnection = true;
      connected.value = true;
      retryMs = RETRY_MIN_MS;
      watchForSilence();
    };
    source.addEventListener("clock", (message) => (clock.value = JSON.parse(message.data) as PartyClock | null));
    source.onmessage = (message) => {
      if (silentTimer) clearTimeout(silentTimer);
      silentTimer = null;
      let next: PartyPlayerState & { kicked?: boolean };
      try {
        next = JSON.parse(message.data) as PartyPlayerState;
      } catch {
        return;
      }
      if (!next.me) {
        if (next.kicked) enterKicked();
        else backToJoin("The host removed you from the game.");
        return;
      }
      receive(next);
    };
    source.onerror = () => {
      connected.value = false;
      if (source?.readyState !== EventSource.CLOSED) return;
      if (silentTimer) clearTimeout(silentTimer);
      silentTimer = null;
      stopWatching();
      retryTimer = setTimeout(() => void resume(), retryMs);
      retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
    };
  }

  // A dropped stream is either the network or a party restart, which ends
  // every player session; /me tells the two apart.
  async function resume(): Promise<void> {
    try {
      await $fetch(api("me"));
      view.value = "joined";
      connect();
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 403) {
        enterBanned();
        return;
      }
      if (status === 410 && view.value === "joined") {
        enterKicked();
        return;
      }
      if (status === 401 || status === 410) {
        backToJoin(view.value === "joined" ? "The game restarted. Join again to keep playing." : null);
        return;
      }
      if (view.value === "checking") view.value = "join";
      retryTimer = setTimeout(() => void resume(), retryMs);
      retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
    }
  }

  async function join(name: string): Promise<string | null> {
    try {
      const result = await $fetch<{ player: { name: string } }>(api("join"), {
        method: "POST",
        body: { name },
      });
      if (!seat) storeName(result.player.name);
      savedName.value = result.player.name;
      notice.value = null;
      view.value = "joined";
      connect();
      return null;
    } catch (err) {
      if ((err as { statusCode?: number }).statusCode === 403) {
        enterBanned();
        return null;
      }
      return extractErrorMessage(err, "Could not join. Check you are on the same network.");
    }
  }

  async function rename(name: string): Promise<string | null> {
    try {
      const result = await $fetch<{ name: string }>(api("name"), { method: "POST", body: { name } });
      if (!seat) storeName(result.name);
      savedName.value = result.name;
      pollSoon();
      return null;
    } catch (err) {
      return extractErrorMessage(err, "Could not change your name.");
    }
  }

  const buzzing = ref(false);

  // The server decides who was first; the phone only asks.
  async function buzz(): Promise<void> {
    if (buzzing.value) return;
    buzzing.value = true;
    try {
      const result = await $fetch<{ accepted: boolean }>(api("buzz"), { method: "POST" });
      if (result.accepted) navigator.vibrate?.(120);
    } catch {
      // The stream still shows the true state; a lost buzz just stays unanswered.
    } finally {
      buzzing.value = false;
      pollSoon();
    }
  }

  let picking = false;
  let nextPick: number | null = null;

  // A pick can change until the reveal. One request at a time, the latest tap
  // last, so an older pick never lands on top of a newer one.
  async function pickChoice(pick: number): Promise<void> {
    nextPick = pick;
    if (picking) return;
    picking = true;
    try {
      while (nextPick !== null) {
        const sending: number = nextPick;
        nextPick = null;
        await $fetch(api("choice"), { method: "POST", body: { pick: sending } });
      }
      navigator.vibrate?.(60);
    } catch {
      // The stream still shows the true state; a lost pick can be tapped again.
      nextPick = null;
    } finally {
      picking = false;
      pollSoon();
    }
  }

  const voting = ref(false);

  /** Votes to skip the revealed song, or takes the vote back. */
  async function voteSkip(): Promise<void> {
    const { skipVote, song } = state.value ?? {};
    if (voting.value || !skipVote || !song) return;
    voting.value = true;
    try {
      await $fetch(api("skip"), { method: "POST", body: { song: song.number, on: !skipVote.voted, direct: skipVote.direct } });
    } catch {
      // The stream still shows the true state; a lost vote can be tapped again.
    } finally {
      voting.value = false;
      pollSoon();
    }
  }

  /** A year or score guess, which can be sent again to change it; false when it did not get through. */
  async function saveNumber(pick: number): Promise<boolean> {
    try {
      await $fetch(api("choice"), { method: "POST", body: { pick }, retry: 0 });
      return true;
    } catch {
      return false;
    } finally {
      pollSoon();
    }
  }

  /** Sends what is typed so far; false when it did not get through. */
  async function saveTyped(song: number, answer: TypedAnswer, ready: boolean): Promise<boolean> {
    try {
      await $fetch(api("answer"), { method: "POST", body: { song, answer, ready }, retry: 0 });
      return true;
    } catch {
      return false;
    }
  }

  /** The captain's name for their team; why not, when it was refused. */
  async function nameTeam(name: string): Promise<string | null> {
    try {
      await $fetch(api("team-name"), { method: "POST", body: { name }, retry: 0 });
      return null;
    } catch (err) {
      return extractErrorMessage(err, "That did not go through. Try again.");
    } finally {
      pollSoon();
    }
  }

  /** One step around the looting box. Not retried: the next step says the same and more. */
  const lootSync: LootSync = async (target, wish, map) =>
    (await $fetch<{ box: LootBox | null }>(api("loot"), { method: "POST", body: { ...target, ...wish, map }, retry: 0, timeout: POLL_TIMEOUT_MS })).box;

  onMounted(() => {
    if (!seat) savedName.value = readStoredName();
    document.addEventListener("visibilitychange", onVisible);
    void resume();
  });
  onBeforeUnmount(() => {
    document.removeEventListener("visibilitychange", onVisible);
    closeStream();
  });

  function joinAgain() {
    notice.value = null;
    view.value = "join";
  }

  return { view, state, clock, connected, notice, savedName, join, joinAgain, rename, buzz, buzzing, pickChoice, saveNumber, saveTyped, voteSkip, voting, nameTeam, lootSync, watching: false };
}
