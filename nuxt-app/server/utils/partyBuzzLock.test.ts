import { describe, expect, it } from "vitest";
import { applyPartyCommand, initialPartyState, NO_EFFECTS, parsePartyCommand, toDisplayState, toHostState, toPlayerState, withThemeHistory, type PartyGameState, type PartyQueueItem } from "./partyGame.ts";
import { DEFAULT_PARTY_OPTIONS, type PartyOptions } from "./partyOptions.ts";
import { DEFAULT_POINTS, parsePartyPoints } from "./partyPoints.ts";

type Command = Parameters<typeof applyPartyCommand>[1];
const run = (state: PartyGameState, ...commands: Command[]) => commands.reduce((at, command) => applyPartyCommand(at, command, { now: () => 1000 }), state);
const song = (id: number): PartyQueueItem => ({
  token: `t${id}`, cardId: id, clip: { kind: "video", source: { type: "local", path: "/a.webm" } },
  details: { year: null, season: null, format: null, averageScore: null, genres: [], tags: [] } as never,
  answer: { animeTitleEnglish: "Show", animeTitleRomaji: "Show", animeTitleNative: "Show", songTitle: "S", artistName: "A", themeSlot: "OP1", coverImageUrl: null, facts: {} } as never,
});

function game(options: Partial<PartyOptions> = {}, songs = 3): PartyGameState {
  return applyPartyCommand(
    run(
      initialPartyState(),
      { type: "playerJoin", name: "Aki", claimId: null },
      { type: "playerJoin", name: "Bea", claimId: null },
      { type: "buzzer", enabled: true },
      { type: "options", options: { ...DEFAULT_PARTY_OPTIONS, ...options } },
    ),
    { type: "load", cardIds: [1] },
    { loaded: Array.from({ length: songs }, (_, i) => song(i + 1)) },
  );
}
const buzz = (playerId: number): Command => ({ type: "buzz", playerId });

describe("buzzer lock", () => {
  it("sits a wrong buzz out for the rest of the song by default", () => {
    const wrong = run(game(), { type: "play" }, buzz(1), { type: "play" });
    expect(toPlayerState(wrong, 1, 1000).buzzer).toMatchObject({ canBuzz: false, lockedOut: true, cooldownMs: 0 });
    expect(run(wrong, { type: "next" }).buzz.lockedOut).toEqual([]);
  });

  it("ignores old saved deductions and lets the host release a player", () => {
    const old = { ...DEFAULT_POINTS, other: { ...DEFAULT_POINTS.other, wrongBuzz: 3 } };
    expect(parsePartyPoints(old)).toEqual(DEFAULT_POINTS);
    const wrong = run(game(), buzz(1), { type: "play" });
    expect(wrong.scoreboard.players[0]!.score).toBe(0);
    expect(run(wrong, { type: "buzzReset", id: 1 }, buzz(1)).buzz.playerId).toBe(1);
  });

  it("keeps the lock after the next player answers", () => {
    const line = run(game(), { type: "play" }, buzz(1), buzz(2), { type: "play" });
    expect(line).toMatchObject({ playing: false, buzz: { playerId: 2, lockedOut: [1] } });
    expect(run(line, { type: "play" }).buzz.lockedOut).toEqual([1, 2]);
    expect(run(line, { type: "score", op: "adjust", id: 2, delta: 1 })).toMatchObject({ playing: true, buzz: { winnerId: 2, lockedOut: [1] } });
  });
});

describe("a timed buzzer lock", () => {
  const timed = { buzzLock: { mode: "time" as const, seconds: 7 } };

  it("counts down for right and wrong answers alike, then lets them buzz again", () => {
    for (const answer of [{ type: "play" }, { type: "score", op: "adjust", id: 1, delta: 1 }] as Command[]) {
      const answered = run(game(timed), { type: "play" }, buzz(1), answer);
      expect(answered).toMatchObject({ playing: true, buzzCooldowns: { 1: 8000 } });
      expect(toPlayerState(answered, 1, 2000).buzzer).toMatchObject({ canBuzz: false, lockedOut: false, cooldownMs: 6000 });
      expect(run(answered, buzz(2)).buzz.playerId).toBe(2);
      const over = run(answered, { type: "cooldownOver", now: 8000 });
      expect(run(over, buzz(1)).buzz).toMatchObject({ playerId: 1, lockedOut: [] });
    }
  });

  it("starts the wait only once the line is through", () => {
    const line = run(game(timed), { type: "play" }, buzz(1), buzz(2), { type: "play" });
    expect(line).toMatchObject({ playing: false, buzzCooldowns: {}, buzz: { playerId: 2, lockedOut: [1] } });
    expect(run(line, { type: "play" }).buzzCooldowns).toEqual({ 1: 8000, 2: 8000 });
  });
});

describe("a right answer with a song-long lock", () => {
  it("uses up that player's buzz until the next song or a reset", () => {
    const right = run(game(), { type: "play" }, buzz(1), { type: "score", op: "adjust", id: 1, delta: 1 });
    expect(toPlayerState(right, 1).buzzer).toMatchObject({ canBuzz: false, lockReason: "right" });
    expect(toPlayerState(right, 2).buzzer.canBuzz).toBe(true);
    for (const command of [{ type: "next" }, { type: "buzzReset" }, { type: "buzzReset", id: 1 }] as Command[]) {
      expect(toPlayerState(run(right, command), 1).buzzer.canBuzz, JSON.stringify(command)).toBe(true);
    }
  });
});

describe("a lock held until the host unlocks it", () => {
  const hold = { type: "buzzLock", id: 1, hold: true } as const;

  it("outlasts songs, Reset buzzers, Shift+G and End game, and only that player's unlock ends it", () => {
    const held = run(game(), hold);
    for (const commands of [[{ type: "next" }], [{ type: "buzzReset" }], [{ type: "buzzLock" }, { type: "buzzLock" }], [{ type: "clear" }]] as Command[][]) {
      expect(toHostState(run(held, ...commands))).toMatchObject({ buzzHolds: [1], buzzLocks: [1] });
    }
    expect(toPlayerState(run(held, { type: "next" }), 1).buzzer).toMatchObject({ canBuzz: false, lockReason: "host" });
    expect(toPlayerState(run(held, { type: "next" }), 2).buzzer.canBuzz).toBe(true);
    expect(toPlayerState(run(held, { type: "next" }, { type: "buzzReset", id: 1 }), 1).buzzer.canBuzz).toBe(true);
  });

  it("can be set and lifted after the reveal, and passes a buzz on", () => {
    const revealed = run(game(), { type: "reveal" }, hold);
    expect(revealed.heldLocks).toEqual([1]);
    expect(run(revealed, { type: "buzzReset", id: 1 }).heldLocks).toEqual([]);
    expect(run(game(), { type: "play" }, buzz(1), buzz(2), hold)).toMatchObject({ buzz: { playerId: 2, lockedOut: [] }, heldLocks: [1] });
    expect(run(game(), { ...hold, id: 9 }).heldLocks).toEqual([]);
  });

  it("is only accepted for one player", () => {
    expect(parsePartyCommand({ ...hold })).toEqual(hold);
    expect(parsePartyCommand({ type: "buzzLock", hold: true })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "buzzReset", id: 1, hold: true })).toHaveProperty("error");
  });
});

describe("clearing the queue", () => {
  it("drops every song still to come, hand-added ones too, and keeps the one on screen", () => {
    const state = run(game(), { type: "next" });
    state.queue[2]!.manual = true;
    expect(run(state, { type: "queueClear" }).queue.map((item) => item.token)).toEqual(["t1", "t2"]);
    const last = game({}, 1);
    expect(run(last, { type: "queueClear" })).toBe(last);
    expect(parsePartyCommand({ type: "queueClear" })).toEqual({ type: "queueClear" });
  });
});

describe("options in the views", () => {
  it("survive End game and reach the display and the host", () => {
    const state = run(game({ songArtistColors: true, snow: false, rulesSize: 60 }), { type: "clear" });
    expect(state.options.songArtistColors).toBe(true);
    expect(toDisplayState(state)).toMatchObject({ songArtistColors: true, snow: false, rulesSize: 60, bubbles: DEFAULT_PARTY_OPTIONS.bubbles });
    expect(toHostState(state).options).toBe(state.options);
  });

  it("tells the display and phones about versions and the overall number only at the reveal", () => {
    const shows = [
      { aniListId: 1, title: "Show Season 2", year: 2020, current: true, themes: [{ slot: "OP1", song: "S", artist: "A", versions: [{ version: 1, episodes: null }, { version: 2, episodes: null }], match: "playing" as const, slotMatters: false }] },
      { aniListId: 2, title: "Show", year: 2018, current: false, themes: [{ slot: "OP1", song: "Old", artist: "A", versions: [], match: null, slotMatters: false }] },
    ];
    const note = { overall: 2, versions: 2 };
    const guessing = withThemeHistory(game(), "t1", shows);
    expect(toDisplayState(guessing).themeNote).toBeNull();
    expect(toPlayerState(guessing, 1).themeNote).toBeNull();
    expect(toHostState(guessing).themeNote).toEqual(note);
    const revealed = run(guessing, { type: "reveal" });
    expect(toDisplayState(revealed).themeNote).toEqual(note);
    expect(toPlayerState(revealed, 1).themeNote).toEqual(note);
    const hidden = run(revealed, { type: "revealFields", fields: { anime: true, artist: true, song: true, slot: false } });
    expect(toDisplayState(hidden).themeNote).toBeNull();
  });

  it("marks who set a queued song's effects", () => {
    const set = run(game(), { type: "queueEffects", index: 1, effects: { ...NO_EFFECTS, blur: 40 } });
    expect(toHostState(set).queue.map((item) => item.effectsFrom)).toEqual([null, "host", null]);
  });
});

describe("manual buzzer locks", () => {
  it("toggles all buzzers with Shift+B and clears individual overrides without scoring", () => {
    const toggle = { type: "buzzLock" } as const;
    expect(parsePartyCommand(toggle)).toEqual(toggle);
    const locked = run(game(), buzz(1), buzz(2), toggle);
    expect(toHostState(locked).buzzLocks).toEqual([1, 2]);
    const cleared = run(locked, toggle);
    expect(cleared.lockAll).toBe(false);
    expect(toHostState(cleared).buzzLocks).toEqual([]);
    expect(cleared.scoreboard.players.map((p) => p.score)).toEqual([0, 0]);
    expect(run(cleared, buzz(2)).buzz.playerId).toBe(2);
    const again = run(cleared, toggle, { type: "buzzReset", id: 1 }, buzz(1), toggle);
    expect(again).toMatchObject({ lockAll: false, manualLocks: {}, buzz: { playerId: null, waiting: [] } });
    expect(run(locked, { type: "next" }, toggle).lockAll).toBe(true);
    expect(run(locked, { type: "buzzReset" }, toggle).lockAll).toBe(true);
  });

  it("passes an active buzz to the next player without a penalty and outlasts a cooldown", () => {
    const locked = run(game(), { type: "play" }, buzz(1), buzz(2), { type: "buzzLock", id: 1 });
    expect(locked.buzz.playerId).toBe(2);
    expect(locked.scoreboard.players[0]?.score).toBe(0);
    const later = run(locked, { type: "play" }, { type: "cooldownOver", now: 10000 }, buzz(1));
    expect(later.buzz.playerId).toBeNull();
    expect(toPlayerState(later, 1).buzzer.lockedOut).toBe(true);
    expect(run(later, { type: "buzzReset", id: 1 }, buzz(1)).buzz.playerId).toBe(1);
  });

  it("locks everyone including late joiners until released or the next song", () => {
    const locked = run(game(), buzz(1), buzz(2), { type: "buzzLock" }, { type: "playerJoin", name: "C", claimId: null });
    expect(toHostState(locked).buzzLocks).toEqual([1, 2, 3]);
    expect(run(locked, buzz(3)).buzz.playerId).toBeNull();
    expect(toHostState(run(locked, { type: "buzzReset", id: 2 })).buzzLocks).toEqual([1, 3]);
    for (const type of ["buzzReset", "next"] as const) {
      const fresh = run(locked, { type });
      expect(toHostState(fresh).buzzLocks).toEqual([]);
      expect(run(fresh, buzz(1)).buzz.playerId).toBe(1);
    }
  });
});
