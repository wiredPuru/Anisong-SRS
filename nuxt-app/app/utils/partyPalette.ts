import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { buzzersUsed } from "./partyBuzzOrder";
import { choicesOpen, choiceUnavailable } from "./partyChoiceCategories";
import { setRandom } from "./partyEffectOptions";
import {
  buildHostAction,
  hostActionById,
  hostActionKeyLabel,
  hostHasGame,
  playingVideo,
  type HostActionContext,
  type HostActionId,
} from "./partyHostActions";

export type PaletteGroup = "Playback" | "Screen" | "Players" | "Round" | "Show" | "Game" | "Panels";
export type PaletteKind = "toggle" | "action" | "jump";
export type HostTab = "round" | "screen" | "players" | "game" | "themes" | "layout";
/** Commands the dashboard handles itself, with no server command. */
export type PaletteLocalId = "addToDeck" | "help" | "ambient" | "exportSession" | "saveSession" | "pastSessions" | "library" | "videos" | "setLists" | "looting" | "teamEvent" | "tunnel" | "temporaryTunnel" | "phone";

/** Page state the palette reads that is not in the party state. */
export interface PaletteLocal {
  ambientOn: boolean;
  phoneOpen: boolean;
}

export interface PartyPaletteCommand {
  id: string;
  title: string;
  /** What it is called right now, where that depends on the game. */
  titleNow?(host: PartyHostState): string;
  group: PaletteGroup;
  keywords: readonly string[];
  kind: PaletteKind;
  hotkey?: string;
  /** The `data-palette-target` a pick scrolls to. */
  target?: string;
  /** The settings tab that target lives on, when it is in the tabbed column. */
  tab?: HostTab;
  local?: PaletteLocalId;
  state?(host: PartyHostState, local: PaletteLocal): boolean;
  /** Why the command cannot run now, or null when it can. */
  available?(host: PartyHostState): string | null;
  run?(host: PartyHostState, ctx: HostActionContext): PartyHostCommand | null;
}

export const NEEDS_GAME = "Start a game first";

const needsGame = (host: PartyHostState): string | null => (hostHasGame(host) ? null : NEEDS_GAME);

function fromHostAction(
  actionId: HostActionId,
  fields: Omit<PartyPaletteCommand, "id" | "hotkey" | "run" | "available">,
): PartyPaletteCommand {
  const action = hostActionById(actionId);
  return {
    id: actionId,
    hotkey: hostActionKeyLabel(action) || undefined,
    ...fields,
    available: action.needsGame ? needsGame : undefined,
    run: (host, ctx) => buildHostAction(action, host, ctx),
  };
}

function jump(id: string, title: string, keywords: readonly string[], extra: Partial<PartyPaletteCommand> = {}): PartyPaletteCommand {
  return { id: `panel-${id}`, title, group: "Panels", keywords, kind: "jump", target: id, ...extra };
}

export const PARTY_PALETTE_COMMANDS: readonly PartyPaletteCommand[] = [
  fromHostAction("playPause", { title: "Play / pause", group: "Playback", keywords: ["resume", "stop", "start"], kind: "action" }),
  fromHostAction("reveal", { title: "Reveal", group: "Playback", keywords: ["answer", "show answer", "next question"], kind: "action", titleNow: (host) => (playingVideo(host) ? "Next question" : "Reveal") }),
  fromHostAction("next", { title: "Next song", group: "Playback", keywords: ["skip", "forward"], kind: "action" }),
  fromHostAction("previous", { title: "Previous song", group: "Playback", keywords: ["back", "last"], kind: "action" }),
  fromHostAction("skip", { title: "Skip to end", group: "Playback", keywords: ["last seconds", "seek"], kind: "action" }),
  fromHostAction("pixelate", {
    title: "Pixelate",
    group: "Screen",
    keywords: ["pixel", "mosaic", "effect"],
    kind: "toggle",
    target: "effects-pixelate",
    state: (host) => host.effects.pixelate > 0,
  }),
  fromHostAction("blur", {
    title: "Blur",
    group: "Screen",
    keywords: ["fuzzy", "effect"],
    kind: "toggle",
    target: "effects-blur",
    state: (host) => host.effects.blur > 0,
  }),
  fromHostAction("bubbles", {
    title: "Bubbles",
    group: "Screen",
    keywords: ["circles", "hide picture", "effect"],
    kind: "toggle",
    target: "effects",
    state: (host) => host.effects.picture === "bubbles",
  }),
  fromHostAction("musicPlayer", {
    title: "Music player",
    group: "Screen",
    keywords: ["hide picture", "no video", "blind", "bars", "effect"],
    kind: "toggle",
    target: "effects",
    state: (host) => host.effects.picture === "music",
  }),
  fromHostAction("mute", {
    title: "Mute",
    group: "Screen",
    keywords: ["sound", "audio", "silence", "volume"],
    kind: "toggle",
    target: "effects-mute",
    state: (host) => host.effects.muted,
  }),
  fromHostAction("clearEffects", { title: "Clear current effects", group: "Screen", keywords: ["reset", "blur", "pixelate", "bubbles", "mute"], kind: "action" }),
  fromHostAction("blurTitles", {
    title: "Blur titles on next song",
    group: "Screen",
    keywords: ["title card", "censor", "scan next", "claude"],
    kind: "action",
  }),
  {
    id: "randomEffect",
    title: "Random effect",
    group: "Screen",
    keywords: ["blur", "pixelate", "bubbles", "surprise", "effects"],
    kind: "toggle",
    target: "effects-random",
    state: (host) => host.effects.random === true,
    run: (host) => ({ type: "effects", target: "current", effects: setRandom(host.effects, !host.effects.random) }),
  },
  {
    id: "keepEffects",
    title: "Keep effects for every song",
    group: "Screen",
    keywords: ["anchor", "lock effects", "pin effects", "all songs"],
    kind: "toggle",
    target: "effects-keep",
    state: (host) => host.keptEffects !== null,
    run: (host) => ({ type: "effectsKeep", effects: host.keptEffects ? null : host.effects }),
  },
  {
    id: "autoEffects",
    title: "Auto effects by difficulty",
    group: "Screen",
    keywords: ["random", "popularity", "blur", "pixelate", "bubbles", "mute", "very easy"],
    kind: "toggle",
    target: "auto-effects",
    tab: "screen",
    state: (host) => host.options.autoEffects.enabled,
    run: (host) => ({ type: "options", options: { ...host.options, autoEffects: { ...host.options.autoEffects, enabled: !host.options.autoEffects.enabled } } }),
  },
  {
    id: "songArtistColors",
    title: "Color the song and artist",
    group: "Screen",
    keywords: ["colour", "names", "highlight", "tell apart"],
    kind: "toggle",
    target: "option-song-artist-colors",
    tab: "screen",
    state: (host) => host.options.songArtistColors,
    run: (host) => ({ type: "options", options: { ...host.options, songArtistColors: !host.options.songArtistColors } }),
  },
  {
    id: "snow",
    title: "Falling snow",
    group: "Screen",
    keywords: ["christmas", "theme", "snowflakes", "winter"],
    kind: "toggle",
    target: "option-snow",
    tab: "themes",
    available: (host) => (host.displayTheme === "christmas" ? null : "Only with the Christmas theme"),
    state: (host) => host.options.snow,
    run: (host) => ({ type: "options", options: { ...host.options, snow: !host.options.snow } }),
  },
  fromHostAction("scoreboard", {
    title: "Show scoreboard",
    group: "Players",
    keywords: ["scores", "points", "standings"],
    kind: "toggle",
    target: "scoreboard",
    state: (host) => host.scoreboard.visible,
  }),
  {
    id: "scoresOnReveal",
    title: "Only show the scoreboard at the reveal",
    group: "Players",
    keywords: ["scores on reveal", "hide scores", "rules"],
    kind: "toggle",
    target: "option-scores-on-reveal",
    tab: "screen",
    state: (host) => host.scoresOnReveal,
    run: (host) => ({ type: "scoresOnReveal", enabled: !host.scoresOnReveal }),
  },
  {
    id: "buzzer",
    title: "Buzzer mode",
    group: "Players",
    keywords: ["buzz", "phones"],
    kind: "toggle",
    state: (host) => host.buzzerEnabled,
    run: (host) => ({ type: "buzzer", enabled: !host.buzzerEnabled }),
  },
  {
    id: "buzzReset",
    title: "Reset buzzers",
    group: "Players",
    keywords: ["rebuzz", "buzz again", "clear", "unlock", "locked out", "wrong"],
    kind: "action",
    target: "scoreboard",
    available: (host) => (buzzersUsed(host) ? null : "Nobody has buzzed on this song"),
    run: () => ({ type: "buzzReset" }),
  },
  {
    id: "phone",
    title: "Phone view",
    group: "Players",
    keywords: ["mobile", "player page", "what players see", "preview", "screen"],
    kind: "toggle",
    target: "phone",
    local: "phone",
    state: (_host, local) => local.phoneOpen,
  },
  {
    id: "showList",
    title: "Show song list",
    group: "Screen",
    keywords: ["song list", "openings and endings", "bonus info", "op", "ed", "themes", "scroll"],
    kind: "toggle",
    target: "option-show-list",
    available: (host) => needsGame(host) ?? (host.queue[host.index]?.video ? "Only for songs" : host.phase === "revealed" ? null : "Only after the reveal"),
    state: (host) => host.showList,
    run: (host) => ({ type: "showList", enabled: !host.showList }),
  },
  {
    id: "voteSkip",
    title: "Vote to skip",
    group: "Players",
    keywords: ["votes", "majority", "skip song", "phones"],
    kind: "toggle",
    state: (host) => host.voteSkip,
    run: (host) => ({ type: "voteSkip", enabled: !host.voteSkip }),
  },
  {
    id: "typing",
    title: "AMQ mode",
    group: "Players",
    keywords: ["type answers", "typing", "anime music quiz", "text", "phones"],
    kind: "toggle",
    state: (host) => host.typingEnabled,
    run: (host) => ({ type: "typing", enabled: !host.typingEnabled }),
  },
  {
    id: "choices",
    title: "Multiple choice",
    group: "Players",
    keywords: ["options", "quiz", "answers", "guess", "claude"],
    kind: "toggle",
    target: "live",
    tab: "round",
    state: choicesOpen,
    available: (host) => needsGame(host) ?? (choicesOpen(host) ? null : choiceUnavailable(host, host.choiceCategory)),
    run: (host) => ({ type: "choices", enabled: !choicesOpen(host) }),
  },
  {
    id: "joinInfo",
    title: "Show join info on screen",
    group: "Players",
    keywords: ["join address", "players join", "link"],
    kind: "toggle",
    target: "join-info",
    tab: "players",
    state: (host) => host.joinInfoVisible,
    run: (host) => ({ type: "joinInfo", visible: !host.joinInfoVisible }),
  },
  {
    id: "tunnel",
    title: "Online join link",
    group: "Players",
    keywords: ["cloudflare", "tunnel", "go online", "internet", "remote", "anywhere"],
    kind: "toggle",
    local: "tunnel",
    state: (host) => Boolean(host) && host.tunnel.status !== "off",
  },
  {
    id: "temporaryTunnel",
    title: "Temporary online link",
    group: "Players",
    keywords: ["cloudflare", "tunnel", "trycloudflare", "without my domain", "quick"],
    kind: "action",
    local: "temporaryTunnel",
    available: (host) => (host.tunnel.status !== "off" ? "Stop the online link first" : null),
  },
  {
    id: "addToDeck",
    title: "Add current song to deck",
    group: "Game",
    keywords: ["library", "save", "deck"],
    kind: "action",
    local: "addToDeck",
    available: (host) => {
      const item = host.queue[host.index];
      return item && !item.video && item.cardId > 0 ? null : "Only library songs can go in a deck";
    },
  },
  {
    id: "songPart",
    title: "Random part",
    group: "Round",
    keywords: ["seconds", "snippet", "short", "clip length", "random"],
    kind: "toggle",
    state: (host) => host.options.songPart.enabled,
    run: (host) => ({ type: "options", options: { ...host.options, songPart: { ...host.options.songPart, enabled: !host.options.songPart.enabled } } }),
  },
  {
    id: "autoAdvance",
    title: "Auto-next",
    group: "Round",
    keywords: ["auto advance", "autoplay", "continue"],
    kind: "toggle",
    state: (host) => host.autoAdvance,
    run: (host) => ({ type: "autoAdvance", enabled: !host.autoAdvance }),
  },
  {
    id: "autoScan",
    title: "Auto-scan title cards",
    group: "Screen",
    keywords: ["title card", "censor", "scan titles", "blur title", "claude"],
    kind: "toggle",
    target: "option-auto-scan",
    state: (host) => host.censorSettings.auto,
    available: needsGame,
    run: (host) => ({ type: "censorSettings", settings: { ...host.censorSettings, auto: !host.censorSettings.auto } }),
  },
  {
    id: "summary",
    title: "End game and show results",
    group: "Round",
    keywords: ["game over", "finish", "summary", "standings", "end screen", "podium", "stats", "thanks for playing"],
    kind: "toggle",
    target: "now-playing",
    state: (host) => host.summaryVisible,
    available: needsGame,
    run: (host) => ({ type: "summary", visible: !host.summaryVisible }),
  },
  {
    id: "music",
    title: "Lobby music",
    group: "Show",
    keywords: ["background music", "playlist"],
    kind: "toggle",
    target: "music",
    tab: "screen",
    state: (host) => host.music.enabled,
    run: (host) => ({ type: "music", ...host.music, enabled: !host.music.enabled }),
  },
  {
    id: "queueClear",
    title: "Clear queue",
    group: "Game",
    keywords: ["empty", "wipe", "remove all", "upcoming", "endless"],
    kind: "action",
    available: (host) => (host.queue.length > host.index + 1 ? needsGame(host) : "No songs are waiting"),
    run: () => ({ type: "queueClear" }),
  },
  {
    id: "exportSession",
    title: "Export session",
    group: "Game",
    keywords: ["log", "csv", "html", "web page", "download", "history", "spreadsheet"],
    kind: "action",
    local: "exportSession",
    available: (host) => (host.sessionSongs ? null : "Nothing has been played yet"),
  },
  {
    id: "saveSession",
    title: "Save session",
    group: "Game",
    keywords: ["keep", "history", "past sessions", "scores"],
    kind: "action",
    local: "saveSession",
    available: (host) => (host.sessionSongs ? null : "Nothing has been played yet"),
  },
  {
    id: "pastSessions",
    title: "Past sessions",
    group: "Game",
    keywords: ["history", "saved", "replay", "old games", "scores"],
    kind: "action",
    local: "pastSessions",
  },
  {
    id: "library",
    title: "Browse library",
    group: "Game",
    keywords: ["songs", "add", "anime", "artists"],
    kind: "action",
    local: "library",
  },
  {
    id: "videos",
    title: "YouTube videos",
    group: "Game",
    keywords: ["youtube", "quiz video", "link", "paste", "download"],
    kind: "action",
    local: "videos",
  },
  {
    id: "setLists",
    title: "Set lists",
    group: "Game",
    keywords: ["playlist", "fixed", "order", "deck", "setlist"],
    kind: "action",
    local: "setLists",
  },
  {
    id: "looting",
    title: "Looting mode",
    group: "Game",
    keywords: ["loot", "box", "battle royale", "collect", "cards", "minigame"],
    kind: "action",
    local: "looting",
  },
  {
    id: "teamEvent",
    title: "Team event",
    group: "Game",
    keywords: ["teams", "random teams", "category", "isekai", "minigame"],
    kind: "action",
    local: "teamEvent",
    available: (host) => (host.teamEvent ? "A team event is already open" : null),
  },
  { id: "help", title: "Shortcuts list", group: "Game", keywords: ["hotkeys", "keys", "help"], kind: "action", hotkey: "?", local: "help" },
  {
    id: "ambient",
    title: "Ambient glow",
    group: "Game",
    keywords: ["background", "glow"],
    kind: "toggle",
    local: "ambient",
    state: (_host, local) => local.ambientOn,
  },
  jump("add-songs", "Add songs", ["add show", "search", "queue a song", "find"]),
  jump("game-modes", "Game modes", ["looting", "team event"]),
  jump("song-info", "Song info", ["anime", "answer", "history"], { available: needsGame }),
  jump("layout", "Host layout", ["panels", "hide", "show", "edit pins", "customize"], { tab: "layout" }),
  jump("queue", "Queue", ["songs", "playlist", "order"], { available: needsGame }),
  jump("now-playing", "Now playing", ["current song", "transport"]),
  jump("scoreboard", "Scoreboard", ["players", "scores", "teams"]),
  jump("rules", "Rules", ["game rules"], { tab: "screen" }),
  jump("buzzer", "Buzzer lock", ["wrong buzz", "lockout", "time out", "wait", "cooldown", "seconds"], { tab: "round" }),
  jump("points", "Point values", ["points", "worth", "scoring", "amq", "multiple choice"], { tab: "round" }),
  jump("live", "Help this song", ["hints", "clues", "live"], { tab: "round" }),
  jump("effects", "Effects", ["screen effects", "picture"]),
  jump("reveal-fields", "Show on reveal", ["reveal fields", "answer"], { tab: "screen" }),
  jump("censor", "Title cards", ["title card", "censor", "blur title", "scan", "claude"], { tab: "screen" }),
  jump("clip-source", "Clip source", ["anisongdb", "animethemes", "where clips come from", "provider"], { tab: "screen" }),
  jump("show", "Show (timer, banner, music)", ["timer", "banner", "music"], { tab: "screen" }),
  jump("join", "Players join at", ["join", "phones", "address"], { tab: "players" }),
  jump("connect", "Connect a display or phone", ["display link", "host link", "url"], { tab: "players" }),
  jump("new-game", "New game", ["build game", "load", "deck"], { tab: "game" }),
  jump("endless", "Endless playlist", ["endless", "infinite"], { tab: "game" }),
  jump("themes", "Display theme", ["theme", "look", "christmas", "holiday", "style", "text shadow", "outline"], { tab: "themes" }),
];

export const PALETTE_SHORTCUT_LABEL = "Shift+P";

/** Shift+P, with no other modifier; Cmd/Ctrl+P stays the browser's Print. */
export function isPaletteShortcut(event: Pick<KeyboardEvent, "key" | "shiftKey" | "metaKey" | "ctrlKey" | "altKey">): boolean {
  return event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey && event.key.toLowerCase() === "p";
}

export const commandTitle = (command: PartyPaletteCommand, host: PartyHostState | null): string => (host && command.titleNow?.(host)) || command.title;

const OFF_IN_TEAM_EVENT = new Set(["scoreboard", "scoresOnReveal", "buzzer", "typing", "choices", "summary"]);

/** Whether a toggle is on (null for non-toggles) and why the command cannot run now (null when it can). */
export function commandStatus(
  command: PartyPaletteCommand,
  host: PartyHostState | null,
  local: PaletteLocal,
): { on: boolean | null; reason: string | null } {
  const off = host?.teamEvent && OFF_IN_TEAM_EVENT.has(command.id) ? "Off during a team event" : null;
  const reason = off ?? (command.local && !command.available ? null : host ? (command.available?.(host) ?? null) : "Connecting...");
  const on = command.kind === "toggle" && command.state && (host || command.local) ? command.state(host as PartyHostState, local) : null;
  return { on, reason };
}

export function paletteCommandById(id: string): PartyPaletteCommand | null {
  return PARTY_PALETTE_COMMANDS.find((command) => command.id === id) ?? null;
}
