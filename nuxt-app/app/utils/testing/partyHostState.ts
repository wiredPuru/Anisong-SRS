import type { PartyHostState } from "~/composables/usePartyHost";

/** A host state with one song loaded and every option off, for tests. */
export function sampleHostState(overrides: Partial<PartyHostState> = {}): PartyHostState {
  return {
    version: 1,
    phase: "guessing",
    index: 0,
    playing: true,
    queue: [{ cardId: 1, kind: "video", origin: "local", manual: false, effects: null, status: null, censor: null, provider: "local", canSwap: true, aniListId: null, answer: {} as PartyHostState["queue"][number]["answer"] }],
    position: { token: "t", currentTime: 10, duration: 90, playing: true, blocked: false, elapsed: 10 },
    randomStart: false,
    effects: { blur: 0, pixelate: 0, decay: false, decaySeconds: 30, muted: false, picture: "video" },
    nextEffects: null,
    lightning: null,
    live: null,
    choices: null,
    choicePicks: {},
    stake: null,
    timer: null,
    scoreboard: { players: [], teams: [], nextTeamId: 1, visible: false },
    banner: null,
    music: { enabled: false, volume: 0.5 },
    songVolume: 1,
    joinInfoVisible: false,
    rules: "",
    buzzerEnabled: false,
    endless: null,
    revealFields: { anime: true, artist: true, song: true, slot: true },
    autoAdvance: false,
    displayTheme: "neutral",
    censorSettings: { auto: false, blur: 50, model: "sonnet" },
    buzz: { playerId: null, lockedOut: [], winnerId: null },
    currentAwards: [],
    summaryVisible: false,
    currentToken: "t",
    ...overrides,
  };
}
