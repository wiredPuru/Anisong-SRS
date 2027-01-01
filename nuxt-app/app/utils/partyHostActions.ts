import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { EFFECT_OPTIONS, NO_EFFECTS, stepEffect, type SteppedEffect } from "./partyEffectOptions";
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
  | "bubbles"
  | "effectsUp"
  | "effectsDown"
  | "clearEffects"
  | "musicPlayer"
  | "blurTitles"
  | "scoreboard";

export interface HostActionContext {
  /** What the arrows last stepped, so a step up can bring back an effect they took to off. */
  lastStepped?: SteppedEffect;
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
  effectAction("blur", "Blur", "b"),
  effectAction("pixelate", "Pixelate", "x"),
  effectAction("bubbles", "Bubbles", "o"),
  effectAction("musicPlayer", "Music player", "l", "music"),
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

/** Switches one effect on the song now playing, in place of the one it had. Later songs keep theirs. */
function effectAction(id: HostActionId, label: string, key: string, optionId: string = id): HostAction {
  const option = EFFECT_OPTIONS.find((candidate) => candidate.id === optionId)!;
  return {
    id,
    label,
    keys: [key],
    needsGame: true,
    build: (s) => ({ type: "effects", target: "current", effects: option.set(s.effects, !option.on(s.effects)), once: true }),
  };
}

function stepCommand(state: PartyHostState, ctx: HostActionContext, direction: 1 | -1): PartyHostCommand | null {
  const on = (["blur", "pixelate"] as const).find((key) => state.effects[key] > 0);
  const key = on ?? (direction === 1 && state.effects.picture === "video" ? ctx.lastStepped : undefined);
  if (!key) return null;
  ctx.lastStepped = key;
  return { type: "effects", target: "current", effects: stepEffect(state.effects, key, direction), once: true };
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
