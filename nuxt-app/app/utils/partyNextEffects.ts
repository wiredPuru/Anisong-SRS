import type { PartyEffects } from "~/composables/usePartyDisplay";
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { EFFECT_OPTIONS, isPlain, NO_EFFECTS, toggleOption } from "./partyEffectOptions";

/** Shift plus one of these letters switches an effect for the next song; the ids are EFFECT_OPTIONS'. */
export const NEXT_EFFECT_KEYS: Readonly<Record<string, string>> = { b: "blur", x: "pixelate", v: "bubbles", l: "music", m: "muted" };

type NextHost = Pick<PartyHostState, "queue" | "index" | "nextEffects" | "keptEffects">;

/** What the next song will start with: its own queue effects win over the ones set for "next song". */
function effectsForNext(host: NextHost): PartyEffects {
  return host.queue[host.index + 1]?.effects ?? host.nextEffects ?? host.keptEffects ?? NO_EFFECTS;
}

/** The command for Shift plus a letter, or null when that letter has no effect. */
export function nextEffectCommand(host: NextHost, key: string): PartyHostCommand | null {
  const option = EFFECT_OPTIONS.find((candidate) => candidate.id === NEXT_EFFECT_KEYS[key.toLowerCase()]);
  if (!option) return null;
  const toggled = toggleOption(effectsForNext(host), option);
  const nextIndex = host.index + 1;
  if (host.queue[nextIndex]?.effects) {
    const fallsBack = host.nextEffects !== null || host.keptEffects !== null;
    return { type: "queueEffects", index: nextIndex, effects: isPlain(toggled) && !fallsBack ? null : toggled };
  }
  // With effects kept for every song, a clear next song has to say so.
  return { type: "effects", target: "next", effects: isPlain(toggled) && host.keptEffects === null ? null : toggled };
}

/** Names what was set for the next song alone; null when nothing was. */
export function nextEffectsLabel(host: NextHost): string | null {
  const effects = host.queue[host.index + 1]?.effects ?? host.nextEffects;
  if (!effects) return null;
  if (effects.random) return effects.muted ? "Random, Mute" : "Random";
  return EFFECT_OPTIONS.filter((option) => option.on(effects)).map((option) => option.label).join(", ") || "No effects";
}
