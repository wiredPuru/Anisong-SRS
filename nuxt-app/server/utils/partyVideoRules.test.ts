import { describe, expect, it } from "vitest";
import { applyPartyCommand, initialPartyState, lightningStep, shouldRevealEarly, toDisplayState, toHostState, toPlayerState, videoMarksUp, type PartyGameState, type PartyQueueItem } from "./partyGame.ts";
import { currentSession, sessionCsv } from "./partySessionLog.ts";
import { DEFAULT_POINTS, upgradeSavedPoints } from "./partyPoints.ts";
import { partyVideoCardId } from "./partyVideos.ts";

type Command = Parameters<typeof applyPartyCommand>[1];
const video = {
  token: "v",
  cardId: partyVideoCardId("fS_LDSygYb4"),
  video: { id: "fS_LDSygYb4" },
  clip: { kind: "video", source: { type: "local", path: "/videos/fS_LDSygYb4.mp4" } },
  details: {},
  answer: { animeTitleEnglish: "100 Openings", animeTitleRomaji: "100 Openings", animeTitleNative: "100 Openings", songTitle: "YouTube video", artistName: "Akaki", themeSlot: "", coverImageUrl: null, facts: { studios: [], tags: [] } },
} as unknown as PartyQueueItem;

const run = (state: PartyGameState, ...commands: Command[]) => commands.reduce((at, command) => applyPartyCommand(at, command), state);
const score = (state: PartyGameState, id: number) => state.scoreboard.players.find((p) => p.id === id)!.score;
const buzz = (playerId: number): Command => ({ type: "buzz", playerId });
const mark = (id: number): Command => ({ type: "score", op: "mark", id, mark: "anime", on: true });
const plus = (id: number): Command => ({ type: "score", op: "adjust", id, delta: 1 });

function game(cooldown = 0): PartyGameState {
  const joined = run(initialPartyState(), ...["Aki", "Bea"].map((name): Command => ({ type: "playerJoin", name, claimId: null })), { type: "buzzer", enabled: true }, { type: "points", points: { ...DEFAULT_POINTS, other: { ...DEFAULT_POINTS.other, cooldown } } });
  return run(applyPartyCommand(joined, { type: "load", cardIds: [video.cardId] }, { loaded: [video] }), { type: "play" });
}
const rows = (state: PartyGameState) => sessionCsv(currentSession(state)).trim().split("\r\n").slice(1);

describe("a YouTube video in the queue", () => {
  it("never reveals, by hand, by timer or near its end", () => {
    const state = game();
    expect(run(state, { type: "reveal" }).phase).toBe("guessing");
    expect(shouldRevealEarly({ ...state, position: { token: "v", currentTime: 99, duration: 100, playing: true, blocked: false, elapsed: 99 } })).toBe(false);
    expect(lightningStep({ ...state, lightning: { mode: "blind", guessSeconds: 5, revealSeconds: 5 }, position: { token: "v", currentTime: 9, duration: 100, playing: true, blocked: false, elapsed: 9 } })).toBeNull();
  });

  it("points for whoever is answering play the video on, and more can follow", () => {
    const first = run(game(), buzz(1), mark(1));
    expect(first).toMatchObject({ phase: "guessing", playing: true, round: 1, buzz: { playerId: null, winnerId: 1 } });
    const more = run(first, plus(1), plus(1), plus(1));
    expect(more).toMatchObject({ playing: true, round: 1 });
    expect(score(more, 1)).toBe(4);
    const second = run(more, buzz(1));
    expect(second).toMatchObject({ playing: false, round: 2, roundPoints: {}, buzz: { playerId: 1, winnerId: null } });
    expect(score(run(second, plus(1)), 1)).toBe(5);
    expect(toDisplayState(second).item).toMatchObject({ token: "v", round: 2 });
  });

  it("keeps waiting while points go to someone else, are taken away or are corrected", () => {
    const state = run(game(), buzz(1), mark(2), { type: "score", op: "adjust", id: 1, delta: -1 }, { type: "score", op: "set", id: 1, score: 9 });
    expect(state).toMatchObject({ playing: false, buzz: { playerId: 1 } });
  });

  it("play goes through everyone in line before the video moves, at no cost", () => {
    const one = run(game(), buzz(1), buzz(2), { type: "play" });
    expect(one).toMatchObject({ playing: false, buzz: { playerId: 2, waiting: [] } });
    // No getting back in line while the others answer, even once the last question's marks clear.
    expect(toPlayerState(run(one, { type: "newRound" }), 1).buzzer).toMatchObject({ canBuzz: false, lockedOut: true });
    const all = run(one, { type: "play" });
    expect(all).toMatchObject({ playing: true, buzz: { playerId: null, waiting: [] } });
    expect([score(all, 1), score(all, 2)]).toEqual([0, 0]);
  });

  it("everyone can buzz again once the line has been through", () => {
    const state = run(game(), buzz(1), buzz(2), { type: "play" }, { type: "play" });
    expect(toPlayerState(state, 1).buzzer).toMatchObject({ canBuzz: true, lockedOut: false });
    expect(run(state, buzz(2), buzz(1))).toMatchObject({ playing: false, buzz: { playerId: 2, waiting: [1], lockedOut: [] } });
  });

  it("points for the second in line play it on", () => {
    expect(run(game(), buzz(1), buzz(2), { type: "play" }, mark(2))).toMatchObject({ playing: true, buzz: { playerId: null, winnerId: 2 } });
  });

  it("clearing the marks leaves someone's turn to answer alone", () => {
    const state = run(game(), mark(2), buzz(1), { type: "newRound" });
    expect(state).toMatchObject({ round: 2, roundPoints: {}, playing: false, buzz: { playerId: 1 } });
    expect(videoMarksUp(run(game(), mark(2)))).toBe(true);
    expect(videoMarksUp(state)).toBe(false);
  });

  it("the host's marks start over with each question, keeping the points", () => {
    const state = run(game(), mark(1), mark(2), { type: "newRound" }, mark(1));
    expect(state.round).toBe(2);
    expect([score(state, 1), score(state, 2)]).toEqual([2, 1]);
    expect(state.roundPoints).toEqual({ 1: 1 });
  });

  it("logs each scored question on its own line, with who buzzed", () => {
    const state = run(game(), buzz(1), mark(1), { type: "newRound" }, { type: "newRound" }, mark(2));
    expect(rows(state)).toHaveLength(2);
    expect(rows(state)[0]).toMatch(/100 Openings,.*Question 1,Akaki,Aki,1,1.*Right/);
    expect(rows(state)[1]).toMatch(/Question 3,Akaki,Bea,1,1/);
  });

  it("shows phones its title but no answer boxes", () => {
    const phone = toPlayerState(run(game(), { type: "typing", enabled: true }), 1);
    expect(phone.song).toMatchObject({ video: "100 Openings" });
    expect(phone.typing).toBeNull();
  });

  it("the host panel is told it is a video, and a song has no questions to move through", () => {
    expect(toHostState(game()).queue[0]!.video).toBe(true);
    const song = { ...video, token: "s", cardId: 1, video: undefined };
    const plain = applyPartyCommand(initialPartyState(), { type: "load", cardIds: [1] }, { loaded: [song] });
    expect(run(plain, { type: "newRound" })).toBe(plain);
  });
});

describe("the wait before buzzing again on a video", () => {
  const at = (state: PartyGameState, now: number, command: Command) => applyPartyCommand(state, command, { now: () => now });
  const canBuzz = (state: PartyGameState, id: number) => toPlayerState(state, id).buzzer.canBuzz;

  it("holds whoever got it right, for the set time only, while others can buzz", () => {
    const right = at(run(game(4), buzz(1)), 1000, mark(1));
    expect(toPlayerState(right, 1, 2500).buzzer).toMatchObject({ canBuzz: false, cooldownMs: 2500, lockedOut: false });
    expect(run(right, buzz(1))).toBe(right);
    expect(run(right, buzz(2)).buzz.playerId).toBe(2);
    expect(run(right, { type: "cooldownOver", now: 4999 })).toBe(right);
    const over = run(right, { type: "cooldownOver", now: 5000 });
    expect(toPlayerState(over, 1).buzzer).toMatchObject({ canBuzz: true, cooldownMs: 0 });
  });

  it("starts for everyone who answered once the video plays on", () => {
    const first = at(run(game(4), buzz(1), buzz(2)), 1000, { type: "play" });
    expect(first.buzzCooldowns).toEqual({});
    expect(at(first, 9000, { type: "play" }).buzzCooldowns).toEqual({ 1: 13000, 2: 13000 });
    expect(at(first, 9000, mark(2)).buzzCooldowns).toEqual({ 1: 13000, 2: 13000 });
  });

  it("ends with Reset buzzers, and never applies at 0 or on a song", () => {
    const held = at(run(game(4), buzz(1)), 1000, mark(1));
    expect(canBuzz(run(held, { type: "buzzReset" }), 1)).toBe(true);
    expect(canBuzz(run(game(0), buzz(1), mark(1)), 1)).toBe(true);
    const song = applyPartyCommand(game(4), { type: "load", cardIds: [1] }, { loaded: [{ ...video, token: "s", cardId: 1, video: undefined }] });
    expect(run(song, { type: "play" }, buzz(1), { type: "play" }).buzzCooldowns).toEqual({});
  });

  it("ends for one player alone, and an accidental buzz taken back starts none for them", () => {
    const both = at(at(run(game(4), buzz(1), buzz(2)), 1000, { type: "play" }), 1000, { type: "play" });
    expect(toHostState(both).coolingDown).toEqual([1, 2]);
    const one = run(both, { type: "buzzReset", id: 1 });
    expect([canBuzz(one, 1), canBuzz(one, 2)]).toEqual([true, false]);
    const slip = at(at(run(game(4), buzz(1), buzz(2)), 1000, { type: "play" }), 2000, { type: "buzzReset", id: 2 });
    expect(slip).toMatchObject({ playing: true, buzzCooldowns: { 1: 6000 } });
    expect(canBuzz(slip, 2)).toBe(true);
  });

  it("comes with its usual value to points saved before it", () => {
    const { cooldown: _new, ...other } = { ...DEFAULT_POINTS.other, step: 3 };
    expect(upgradeSavedPoints({ ...DEFAULT_POINTS, other })).toEqual({ ...DEFAULT_POINTS, other: { ...other, cooldown: 4 } });
  });
});

it("a video's queue id is steady and out of the songs' range", () => {
  expect(partyVideoCardId("fS_LDSygYb4")).toBe(partyVideoCardId("fS_LDSygYb4"));
  expect(partyVideoCardId("fS_LDSygYb4")).toBeLessThan(-1e10);
  expect(Number.isSafeInteger(partyVideoCardId("aaaaaaaaaaa"))).toBe(true);
});
