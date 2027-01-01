import type { PartyEffects } from "~/composables/usePartyDisplay";
import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { EFFECT_OPTIONS, isPlain, NO_EFFECTS, toggleOption } from "./partyEffectOptions";

/** Shift plus one of these letters switches an effect for the next song; the ids are EFFECT_OPTIONS'. V was bubbles before O and still works. */
export const NEXT_EFFECT_KEYS: Readonly<Record<string, string>> = { b: "blur", x: "pixelate", o: "bubbles", v: "bubbles", l: "music", m: "muted" };

type NextHost = Pick<PartyHostState, "queue" | "index" | "nextEffects" | "keptEffects">;

/** A queue song's own effects have no "Clear over", so they follow the one kept for every song, as the server does. */
export function withKeptClear(effects: PartyEffects | null | undefined, kept: PartyEffects | null): PartyEffects | null {
  if (!effects) return null;
  return kept?.decay ? { ...effects, decay: true, decaySeconds: kept.decaySeconds } : effects;
}

/** What the next song will start with: its own queue effects, then the ones set for "next song", then the auto ones. */
function effectsForNext(host: NextHost): PartyEffects {
  const next = host.queue[host.index + 1];
  return ownEffects(host) ?? host.nextEffects ?? withKeptClear(next?.effects, host.keptEffects) ?? host.keptEffects ?? NO_EFFECTS;
}

/** What the host set on the next song itself, not what auto effects gave it. */
function ownEffects(host: NextHost): PartyEffects | null {
  const next = host.queue[host.index + 1];
  return next?.effectsFrom === "auto" ? null : (next?.effects ?? null);
}

/** The command for Shift plus a letter, for that one song even with effects kept for every song, or null when that letter has no effect. */
export function nextEffectCommand(host: NextHost, key: string): PartyHostCommand | null {
  const option = EFFECT_OPTIONS.find((candidate) => candidate.id === NEXT_EFFECT_KEYS[key.toLowerCase()]);
  if (!option) return null;
  const toggled = toggleOption(effectsForNext(host), option);
  const nextIndex = host.index + 1;
  if (ownEffects(host)) {
    const fallsBack = host.nextEffects !== null || host.keptEffects !== null;
    return { type: "queueEffects", index: nextIndex, effects: isPlain(toggled) && !fallsBack ? null : toggled };
  }
  // With effects kept for every song, or given by difficulty, a clear next song has to say so.
  const plainAnyway = host.keptEffects === null && !host.queue[nextIndex]?.effects;
  const command = { type: "effects", target: "next", effects: isPlain(toggled) && plainAnyway ? null : toggled } as const;
  return host.keptEffects ? { ...command, once: true } : command;
}

/** Names what was set for the next song alone; null when nothing was. */
export function nextEffectsLabel(host: NextHost): string | null {
  const own = ownEffects(host) ?? host.nextEffects;
  if (own) return effectNames(own);
  const auto = host.queue[host.index + 1]?.effects;
  return auto ? `${effectNames(auto)} (auto)` : null;
}

export function effectNames(effects: PartyEffects): string {
  const labels = EFFECT_OPTIONS.filter((option) => option.on(effects)).map((option) => option.label);
  if (effects.random) labels.unshift("Random");
  return labels.join(", ") || "No effects";
}
