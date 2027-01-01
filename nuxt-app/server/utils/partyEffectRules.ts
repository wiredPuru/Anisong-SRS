import { BUBBLE_RANGES, type PartyBubbles } from "./partyOptions.ts";
import type { PartyEffects } from "./partyGame.ts";

type Roll = () => number;

/** How much of an effect is left after `seconds`, from 1 to 0; without "Clear over" it all stays. */
function strengthLeft({ decay, decaySeconds }: PartyEffects, seconds: number): number {
  return decay ? Math.max(0, 1 - Math.max(0, seconds) / decaySeconds) : 1;
}

/** One effect hides the picture at a time. Of several, the one that covered the rest stays. */
export function oneEffect(effects: PartyEffects): PartyEffects {
  if (effects.picture !== "video") return { ...effects, blur: 0, pixelate: 0 };
  return effects.pixelate > 0 ? { ...effects, blur: 0 } : effects;
}

/** Random as an instruction for songs to come, without what one song happened to get from it. */
export function unrolled(effects: PartyEffects): PartyEffects {
  return effects.random ? { ...effects, blur: 0, pixelate: 0, picture: "video" } : effects;
}

/** Random picks blur, pixelate or bubbles for one song and stays marked, so the song after picks again. */
export function rollEffects(effects: PartyEffects, full: { blur: number; pixelate: number }, random: Roll): PartyEffects {
  if (!effects.random) return effects;
  const pick = Math.min(2, Math.floor(random() * 3));
  return { ...effects, blur: pick === 0 ? full.blur : 0, pixelate: pick === 1 ? full.pixelate : 0, picture: pick === 2 ? "bubbles" : "video" };
}

const STEP = 5;
/** Beyond these a roll looks broken: circles too small to see, or too fast to follow. */
const LOOK = { speed: [40, 300], size: [60, 300] } as const;
/** How much of the picture shows, where 1 is the usual bubbles. Keeps big circles few and small ones many. */
const SHOWN = [0.6, 4] as const;
/** How often speed decides the size: fast circles small, slow ones big. The rest are any size. */
const PAIRED = 0.75;
/** How far a paired size can stray from what its speed asks for. */
const STRAY = 0.4;

/** A bubble look for one song that neither gives the picture away nor hides it all. */
export function rollBubbles(random: Roll): PartyBubbles {
  const at = ([min, max]: readonly [number, number], share: number) => min + share * (max - min);
  const between = (range: readonly [number, number]) => at(range, random());
  const stepped = (value: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, Math.round(value / STEP) * STEP));
  const fast = random();
  const paired = random() < PAIRED;
  const big = random();
  const size = stepped(at(LOOK.size, paired ? (1 - fast) * (1 - STRAY) + big * STRAY : big), BUBBLE_RANGES.size);
  return {
    speed: stepped(at(LOOK.speed, fast), BUBBLE_RANGES.speed),
    size,
    count: stepped((between(SHOWN) / (size / 100) ** 2) * 100, BUBBLE_RANGES.count),
    // Half the looks do not pulse at all.
    pulse: stepped((random() * 2 - 1) * 100, BUBBLE_RANGES.pulse),
  };
}

const turnsOn = (from: PartyEffects, to: PartyEffects) =>
  to.blur > from.blur || to.pixelate > from.pixelate || (to.picture !== from.picture && to.picture !== "video") || (to.muted && !from.muted) ||
  to.decaySeconds !== from.decaySeconds || !from.decay || (to.random === true && !from.random);

/**
 * The host's change to the song now playing. "Clear over" counts again from an effect just
 * turned on, or one turned on late would be over before it began; the others go on from
 * where they had faded to. A new time to clear starts over from full, or the strength
 * lost while typing it would be lost for good.
 */
export function changeEffects(from: PartyEffects, clearFrom: number, to: PartyEffects, elapsed: number): { effects: PartyEffects; clearFrom: number } {
  if (!to.decay || !turnsOn(from, to)) return { effects: to, clearFrom };
  if (JSON.stringify({ ...to, decaySeconds: 0 }) === JSON.stringify({ ...from, decaySeconds: 0 })) return { effects: to, clearFrom: elapsed };
  const left = strengthLeft(from, elapsed - clearFrom);
  const effects = { ...to };
  if (to.blur === from.blur) effects.blur = Math.round(to.blur * left);
  if (to.pixelate === from.pixelate) effects.pixelate = Math.round(to.pixelate * left);
  if (left === 0) {
    if (to.picture === from.picture) effects.picture = "video";
    if (from.muted) effects.muted = false;
  }
  return { effects, clearFrom: elapsed };
}

const HIDING = ["blur", "pixelate", "picture"] as const;

/** The effects kept for every song after a change to this one: only what the host changed, not what had faded or was rolled. */
export function changeKept(kept: PartyEffects, from: PartyEffects, to: PartyEffects): PartyEffects {
  const { random: _flag, ...next } = kept;
  const changed = Object.fromEntries(Object.entries(to).filter(([key, value]) => key !== "random" && value !== from[key as keyof PartyEffects]));
  // What hides the picture is one choice, so a new one replaces whichever was kept.
  const hiding = HIDING.some((key) => key in changed) ? { blur: to.blur, pixelate: to.pixelate, picture: to.picture } : {};
  return unrolled({ ...next, ...changed, ...hiding, ...(to.random ? { random: true } : {}) });
}
