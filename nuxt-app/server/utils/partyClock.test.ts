import { describe, expect, it } from "vitest";
import { partyClock } from "./partyClock.ts";
import { initialPartyState, type PartyGameState, type PartyQueueItem } from "./partyGame.ts";

const position = { token: "t1", currentTime: 30.04, duration: 90.01, playing: true, blocked: false, elapsed: 12 };
const item = { token: "t1" } as PartyQueueItem;
const at = (extra: Partial<PartyGameState> = {}): PartyGameState => ({ ...initialPartyState(), queue: [item], index: 0, phase: "guessing", playing: true, position, ...extra });
const lightning = { mode: "regular" as const, guessSeconds: 20, revealSeconds: 8 };

describe("the phones' song clock", () => {
  it("follows the display", () => {
    expect(partyClock(at())).toEqual({ at: 30, duration: 90, playing: true });
    expect(partyClock(at({ position: { ...position, duration: null } }))).toEqual({ at: 30, duration: null, playing: true });
  });

  it("counts only the part being played", () => {
    expect(partyClock(at({ position: { ...position, part: { start: 20, end: 50 } } }))).toEqual({ at: 10, duration: 30, playing: true });
  });

  it("stands still while the song is stopped or the display cannot play", () => {
    expect(partyClock(at({ playing: false }))?.playing).toBe(false);
    for (const stopped of [{ playing: false }, { blocked: true }]) expect(partyClock(at({ position: { ...position, ...stopped } }))?.playing).toBe(false);
  });

  it("is empty before the display reports on this song", () => {
    expect(partyClock(at({ position: null }))).toBeNull();
    expect(partyClock(at({ position: { ...position, token: "t0" } }))).toBeNull();
    expect(partyClock(initialPartyState())).toBeNull();
  });

  it("counts to the reveal and then to the next song in a lightning round", () => {
    expect(partyClock(at({ lightning }))).toEqual({ at: 12, duration: 20, playing: true });
    expect(partyClock(at({ lightning, phase: "revealed", revealedAtElapsed: 9 }))).toEqual({ at: 3, duration: 8, playing: true });
    expect(partyClock(at({ lightning, phase: "revealed", revealedAtElapsed: 1 }))).toEqual({ at: 8, duration: 8, playing: true });
  });
});
