import { PARTY_PALETTE_COMMANDS, paletteCommandById, type PartyPaletteCommand } from "./partyPalette";

export type MoreOptionsSectionId = "queue" | "toggles" | "reveal" | "playback" | "scoreboard";

export const MORE_OPTIONS_SECTIONS: readonly { id: MoreOptionsSectionId; title: string }[] = [
  { id: "queue", title: "Queue" },
  { id: "toggles", title: "Toggles" },
  { id: "reveal", title: "Reveal" },
  { id: "playback", title: "Playback and session" },
  { id: "scoreboard", title: "Scoreboard" },
];

const SECTION_OF: Readonly<Record<string, MoreOptionsSectionId>> = {
  "panel-add-songs": "queue",
  "panel-game-modes": "queue",
  "panel-song-info": "playback",
  "panel-layout": "playback",
  library: "queue",
  "panel-queue": "queue",
  queueClear: "queue",
  "panel-new-game": "queue",
  "panel-endless": "queue",
  pixelate: "toggles",
  blur: "toggles",
  mute: "toggles",
  clearEffects: "toggles",
  bubbles: "toggles",
  musicPlayer: "toggles",
  blurTitles: "toggles",
  randomEffect: "toggles",
  keepEffects: "toggles",
  autoEffects: "toggles",
  songArtistColors: "toggles",
  snow: "toggles",
  songPart: "toggles",
  autoAdvance: "toggles",
  scoresOnReveal: "scoreboard",
  autoScan: "toggles",
  buzzer: "toggles",
  buzzReset: "scoreboard",
  phone: "scoreboard",
  typing: "toggles",
  voteSkip: "toggles",
  choices: "toggles",
  music: "toggles",
  ambient: "toggles",
  "panel-effects": "toggles",
  reveal: "reveal",
  summary: "reveal",
  showList: "reveal",
  "panel-reveal-fields": "reveal",
  "panel-live": "reveal",
  playPause: "playback",
  next: "playback",
  previous: "playback",
  skip: "playback",
  addToDeck: "playback",
  exportSession: "playback",
  saveSession: "playback",
  pastSessions: "playback",
  videos: "queue",
  setLists: "queue",
  looting: "queue",
  teamEvent: "queue",
  help: "playback",
  "panel-now-playing": "playback",
  "panel-show": "playback",
  "panel-clip-source": "playback",
  "panel-censor": "toggles",
  "panel-connect": "playback",
  "panel-themes": "playback",
  scoreboard: "scoreboard",
  joinInfo: "scoreboard",
  tunnel: "scoreboard",
  temporaryTunnel: "scoreboard",
  "panel-scoreboard": "scoreboard",
  "panel-rules": "scoreboard",
  "panel-points": "scoreboard",
  "panel-buzzer": "scoreboard",
  "panel-join": "scoreboard",
};

export function commandSection(id: string): MoreOptionsSectionId | null {
  return SECTION_OF[id] ?? null;
}

/** Every palette command under its More options section, in palette order. */
export function moreOptionsSections(): { id: MoreOptionsSectionId; title: string; commands: PartyPaletteCommand[] }[] {
  return MORE_OPTIONS_SECTIONS.map((section) => ({
    ...section,
    commands: PARTY_PALETTE_COMMANDS.filter((command) => commandSection(command.id) === section.id),
  }));
}

export const PIN_LIMIT = 24;
export const PINS_STORAGE_KEY = "gaqSrs:partyHostPins";
export const DEFAULT_PINS: readonly string[] = ["reveal", "blur", "pixelate", "bubbles", "musicPlayer", "mute", "scoreboard", "buzzer", "choices", "songPart", "autoAdvance", "typing", "voteSkip", "showList", "addToDeck"];
export const FOCUSED_PINS_KEY = "gaqSrs:partyHostPinned";
export const FOCUSED_PINS: readonly string[] = [
  "blur", "pixelate", "bubbles", "musicPlayer", "mute", "panel-effects", "addToDeck",
  "buzzer", "choices", "typing", "voteSkip", "songPart", "autoAdvance", "looting", "teamEvent",
  "scoreboard", "showList", "joinInfo",
  "saveSession", "summary",
];
/** What the focused quick controls take over from the panels that start off the screen. */
const MOVED_HERE: readonly string[] = ["panel-effects", "looting", "teamEvent", "joinInfo", "saveSession", "summary"];

/** A pin that became others: Hide picture was either of these. */
const REPLACED: Readonly<Record<string, readonly string[]>> = { picture: ["bubbles", "musicPlayer"] };

/** Stored pins, keeping known ids in order without repeats; anything unreadable gives the defaults. */
export function parsePins(raw: string | null, defaults: readonly string[] = DEFAULT_PINS): string[] {
  if (raw === null) return [...defaults];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [...defaults];
  }
  if (!Array.isArray(parsed)) return [...defaults];
  const pins: string[] = [];
  for (const id of parsed.flatMap((stored) => (typeof stored === "string" && REPLACED[stored]) || [stored])) {
    if (typeof id === "string" && paletteCommandById(id) && !pins.includes(id)) pins.push(id);
    if (pins.length === PIN_LIMIT) break;
  }
  return pins;
}

/** The focused style's pins; before there are any, the classic ones with what moved here, and without Reveal, the big button. */
export function loadFocusedPins(raw: string | null, classic: string | null): string[] {
  if (raw !== null || classic === null) return parsePins(raw, FOCUSED_PINS);
  return [...new Set([...parsePins(classic).filter((id) => id !== "reveal"), ...MOVED_HERE])].slice(0, PIN_LIMIT);
}

export type PinGroupId = "song" | "round" | "screen" | "game";
const PIN_GROUPS: readonly { id: PinGroupId; title: string }[] = [
  { id: "song", title: "This song" },
  { id: "round", title: "Round" },
  { id: "screen", title: "On the screen" },
  { id: "game", title: "Game" },
];
const PINS_IN: Readonly<Record<Exclude<PinGroupId, "game">, readonly string[]>> = {
  song: ["reveal", "playPause", "next", "previous", "skip", "blur", "pixelate", "bubbles", "musicPlayer", "mute", "randomEffect", "keepEffects", "clearEffects", "blurTitles", "panel-effects", "addToDeck", "panel-song-info", "panel-live"],
  round: ["buzzer", "buzzReset", "choices", "typing", "voteSkip", "songPart", "autoAdvance", "autoEffects", "looting", "teamEvent", "panel-points", "panel-buzzer"],
  screen: ["scoreboard", "scoresOnReveal", "showList", "joinInfo", "songArtistColors", "snow", "music", "panel-rules", "panel-show", "panel-reveal-fields", "panel-themes"],
};

/** The pins under their headings, each in the order it was pinned; an empty group is left out. */
export function groupPins(pins: readonly string[]): { id: PinGroupId; title: string; pins: string[] }[] {
  const groupOf = (pin: string): PinGroupId => (["song", "round", "screen"] as const).find((id) => PINS_IN[id].includes(pin)) ?? "game";
  return PIN_GROUPS.map((group) => ({ ...group, pins: pins.filter((pin) => groupOf(pin) === group.id) })).filter((group) => group.pins.length);
}

/** Pins with `id` added at the end or removed; unchanged when adding would pass the limit. */
export function togglePin(pins: readonly string[], id: string): string[] {
  if (pins.includes(id)) return pins.filter((pin) => pin !== id);
  if (pins.length >= PIN_LIMIT || !paletteCommandById(id)) return [...pins];
  return [...pins, id];
}
