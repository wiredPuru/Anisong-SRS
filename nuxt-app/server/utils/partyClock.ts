import { currentPartyItem, type PartyGameState } from "./partyGame.ts";

/** How far into the song the display is, for the phones' progress bar. */
export interface PartyClock {
  at: number;
  /** Null until the display knows the clip's length. */
  duration: number | null;
  playing: boolean;
}

/** In a lightning round the clip is cut short, so the time counts to the reveal, then to the next song. */
export function partyClock(state: PartyGameState): PartyClock | null {
  const { position, lightning } = state;
  const item = currentPartyItem(state);
  if (!item || !position || position.token !== item.token) return null;
  const playing = state.playing && position.playing && !position.blocked;
  if (position.part && !lightning) return clock(position.currentTime - position.part.start, position.part.end - position.part.start, playing);
  if (!lightning || item.video) return clock(position.currentTime, position.duration, playing);
  if (state.phase !== "revealed") return clock(position.elapsed, lightning.guessSeconds, playing);
  return clock(position.elapsed - (state.revealedAtElapsed ?? lightning.guessSeconds), lightning.revealSeconds, playing);
}

const tenths = (seconds: number) => Math.round(seconds * 10) / 10;

function clock(at: number, duration: number | null, playing: boolean): PartyClock {
  const inside = Math.min(Math.max(0, at), duration ?? Infinity);
  return { at: tenths(inside), duration: duration === null ? null : tenths(duration), playing };
}
