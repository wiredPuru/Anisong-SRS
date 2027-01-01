import type { PartyPicture } from "~/composables/usePartyDisplay";
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { FULL_BLUR, FULL_PIXELATE, NO_EFFECTS, setStrength, stepEffects, type SteppedEffect } from "./partyEffectOptions";
import { togglePicture } from "./partyPicture";
import { skipTarget } from "./partySkip";
import { teamEventStep } from "./partyTeamEvent";

export type HostActionId =
  | "playPause"
  | "reveal"
  | "next"
  | "previous"
  | "skip"
  | "mute"
  | "blur"
  | "pixelate"
  | "effectsUp"
  | "effectsDown"
  | "clearEffects"
  | "musicPlayer"
  | "picture"
  | "blurTitles"
  | "scoreboard";

export interface HostActionContext {
  /** The hiding picture the command bar brings back; the picture action updates it. */
  lastHidingPicture: PartyPicture;
  /** What the arrows last stepped, so a step up can bring back an effect they took to off. */
  lastStepped?: SteppedEffect[];
}

export interface HostAction {
  id: HostActionId;
  label: string;
  /** `KeyboardEvent.key` values, lowercased, that run this action. */
  keys: readonly string[];
  needsGame: boolean;
  build(state: PartyHostState, ctx: HostActionContext): PartyHostCommand | null;
}

/** A YouTube video is on: one long item with a question counter in place of a reveal. */
export function playingVideo(state: PartyHostState): boolean {
  return state.queue[state.index]?.video === true;
}

/** A video that has no scan yet, or whose last one failed; a finished scan is never paid for twice by accident. */
export function canScanTitles(state: PartyHostState, index: number): boolean {
  const item = state.queue[index];
  return item?.kind === "video" && !item.video && (item.censor === null || item.censor.status === "failed");
}

export const HOST_ACTIONS: readonly HostAction[] = [
  { id: "playPause", label: "Play / pause", keys: [" "], needsGame: true, build: (s) => ({ type: s.playing ? "pause" : "play" }) },
  { id: "reveal", label: "Reveal", keys: ["r"], needsGame: true, build: (s) => ({ type: playingVideo(s) ? "newRound" : "reveal" }) },
  { id: "next", label: "Next song", keys: ["n"], needsGame: true, build: () => ({ type: "next" }) },
  { id: "previous", label: "Previous song", keys: ["p"], needsGame: true, build: () => ({ type: "previous" }) },
  {
    id: "skip",
    label: "Skip to end",
    keys: ["e"],
    needsGame: true,
    build(s) {
      // The end of a video is the end of every question left in it.
      const seconds = playingVideo(s) ? null : skipTarget(s.position?.part?.end ?? s.position?.duration);
      return seconds === null ? null : { type: "seek", seconds, skip: true };
    },
  },
  {
    id: "mute",
    label: "Mute",
    keys: ["m"],
    needsGame: false,
    build: (s) => ({ type: "effects", target: "current", effects: { ...s.effects, muted: !s.effects.muted } }),
  },
  {
    id: "blur",
    label: "Blur",
    keys: ["b"],
    needsGame: true,
    build: (s) => ({ type: "effects", target: "current", effects: setStrength(s.effects, "blur", s.effects.blur > 0 ? 0 : FULL_BLUR) }),
  },
  {
    id: "pixelate",
    label: "Pixelate",
    keys: ["x"],
    needsGame: true,
    build: (s) => ({
      type: "effects",
      target: "current",
      effects: setStrength(s.effects, "pixelate", s.effects.pixelate > 0 ? 0 : FULL_PIXELATE),
    }),
  },
  { id: "effectsUp", label: "Stronger effect", keys: ["arrowright"], needsGame: true, build: (s, ctx) => stepCommand(s, ctx, 1) },
  { id: "effectsDown", label: "Weaker effect", keys: ["arrowleft"], needsGame: true, build: (s, ctx) => stepCommand(s, ctx, -1) },
  {
    id: "clearEffects",
    label: "Clear current effects",
    keys: ["v"],
    needsGame: true,
    build: () => ({ type: "effects", target: "current", effects: NO_EFFECTS, once: true }),
  },
  {
    id: "musicPlayer",
    label: "Music player",
    keys: ["l"],
    needsGame: true,
    build: (s) => ({
      type: "effects",
      target: "current",
      once: true,
      effects: { ...s.effects, picture: s.effects.picture === "music" ? "video" : "music" },
    }),
  },
  {
    id: "picture",
    label: "Hide picture",
    keys: [],
    needsGame: true,
    build(s, ctx) {
      const toggled = togglePicture(s.effects.picture, ctx.lastHidingPicture);
      ctx.lastHidingPicture = toggled.lastHiding;
      return { type: "effects", target: "current", effects: { ...s.effects, picture: toggled.picture } };
    },
  },
  {
    id: "blurTitles",
    label: "Blur titles on the next song",
    keys: ["c"],
    needsGame: true,
    build: (s) => (canScanTitles(s, s.index + 1) ? { type: "censorScan", index: s.index + 1 } : null),
  },
  {
    id: "scoreboard",
    label: "Show scoreboard",
    keys: ["s"],
    needsGame: false,
    build: (s) => ({ type: "score", op: "show", visible: !s.scoreboard.visible }),
  },
];

function stepCommand(state: PartyHostState, ctx: HostActionContext, direction: 1 | -1): PartyHostCommand | null {
  const on = (["blur", "pixelate"] as const).filter((key) => state.effects[key] > 0);
  const keys = on.length ? on : direction === 1 ? (ctx.lastStepped ?? []) : [];
  if (!keys.length) return null;
  ctx.lastStepped = [...keys];
  return { type: "effects", target: "current", effects: stepEffects(state.effects, keys, direction) };
}

export function hostHasGame(state: PartyHostState): boolean {
  return state.index >= 0 && state.queue.length > 0;
}

export function hostActionById(id: HostActionId): HostAction {
  const action = HOST_ACTIONS.find((candidate) => candidate.id === id);
  if (!action) throw new Error(`Unknown host action: ${id}`);
  return action;
}

export function hostActionForKey(key: string): HostAction | null {
  const lowered = key.toLowerCase();
  return HOST_ACTIONS.find((action) => action.keys.includes(lowered)) ?? null;
}

/** The command an action sends now, or null when it cannot run (no game, no duration yet). */
export function buildHostAction(action: HostAction, state: PartyHostState | null, ctx: HostActionContext): PartyHostCommand | null {
  if (!state) return null;
  if (action.needsGame && !hostHasGame(state)) return null;
  // With no song on, moving on from a team event is what both of these are pressed for.
  if ((action.id === "next" || action.id === "playPause") && teamEventStep(state.teamEvent)) return { type: "teamEvent", op: "continue" };
  return action.build(state, ctx);
}

/** How an action's first key reads in the UI: "Space", "→", "X". */
export function hostActionKeyLabel(action: HostAction): string {
  const key = action.keys[0] ?? "";
  if (key === " ") return "Space";
  if (key === "arrowright") return "→";
  if (key === "arrowleft") return "←";
  return key.toUpperCase();
}
