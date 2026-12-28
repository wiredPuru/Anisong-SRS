import { describe, expect, it } from "vitest";
import { applyPartyCommand, initialPartyState, NO_EFFECTS, parsePartyCommand, toDisplayState, toHostState, toPlayerState, withThemeHistory, type PartyGameState, type PartyQueueItem } from "./partyGame.ts";
import { DEFAULT_PARTY_OPTIONS, type PartyOptions } from "./partyOptions.ts";
import { DEFAULT_POINTS } from "./partyPoints.ts";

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
      { type: "points", points: { ...DEFAULT_POINTS, other: { ...DEFAULT_POINTS.other, wrongBuzz: 1 } } },
      { type: "options", options: { ...DEFAULT_PARTY_OPTIONS, ...options } },
    ),
    { type: "load", cardIds: [1] },
    { loaded: Array.from({ length: songs }, (_, i) => song(i + 1)) },
  );
}
const buzz = (playerId: number): Command => ({ type: "buzz", playerId });
const timed = { buzzLock: { mode: "time" as const, seconds: 5 } };

describe("buzzer lock", () => {
  it("sits a wrong buzz out for the rest of the song by default", () => {
    const wrong = run(game(), { type: "play" }, buzz(1), { type: "play" });
    expect(toPlayerState(wrong, 1, 1000).buzzer).toMatchObject({ canBuzz: false, lockedOut: true, cooldownMs: 0 });
    expect(run(wrong, { type: "next" }).buzz.lockedOut).toEqual([]);
  });

  it("can last a set time instead, still costing the wrong-buzz points", () => {
    const wrong = run(game(timed), { type: "play" }, buzz(1), { type: "play" });
    expect(wrong).toMatchObject({ playing: true, buzzCooldowns: { 1: 6000 } });
    expect(wrong.scoreboard.players[0]!.score).toBe(-1);
    expect(toPlayerState(wrong, 1, 2000).buzzer).toMatchObject({ canBuzz: false, lockedOut: false, cooldownMs: 4000 });
    const over = run(wrong, { type: "cooldownOver", now: 6000 });
    expect(toPlayerState(over, 1, 6000).buzzer.canBuzz).toBe(true);
    expect(run(over, buzz(1)).buzz).toMatchObject({ playerId: 1, lockedOut: [] });
  });

  it("starts the wait only once the line is through", () => {
    const line = run(game(timed), { type: "play" }, buzz(1), buzz(2), { type: "play" });
    expect(line).toMatchObject({ playing: false, buzzCooldowns: {}, buzz: { playerId: 2, lockedOut: [1] } });
    expect(toPlayerState(line, 1, 1000).buzzer.lockedOut).toBe(true);
    expect(run(line, { type: "play" }).buzzCooldowns).toEqual({ 1: 6000, 2: 6000 });
    expect(run(line, { type: "score", op: "adjust", id: 2, delta: 1 })).toMatchObject({ playing: true, buzzCooldowns: { 1: 6000 }, buzz: { winnerId: 2 } });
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
    const state = run(game({ songArtistColors: true, rulesSize: 60 }), { type: "clear" });
    expect(state.options.songArtistColors).toBe(true);
    expect(toDisplayState(state)).toMatchObject({ songArtistColors: true, rulesSize: 60, bubbles: DEFAULT_PARTY_OPTIONS.bubbles });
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
