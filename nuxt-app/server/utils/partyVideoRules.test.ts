import { describe, expect, it } from "vitest";
import { applyPartyCommand, initialPartyState, lightningStep, shouldRevealEarly, toDisplayState, toHostState, toPlayerState, videoMarksUp, type PartyGameState, type PartyQueueItem } from "./partyGame.ts";
import { currentSession, sessionCsv } from "./partySessionLog.ts";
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

function game(): PartyGameState {
  const joined = run(initialPartyState(), ...["Aki", "Bea"].map((name): Command => ({ type: "playerJoin", name, claimId: null })), { type: "buzzer", enabled: true });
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

  it("playing on after a buzz costs nothing and lets everyone buzz again", () => {
    const state = run(game(), buzz(1), buzz(2), { type: "play" });
    expect(state).toMatchObject({ playing: true, buzz: { playerId: null, waiting: [] } });
    expect([score(state, 1), score(state, 2)]).toEqual([0, 0]);
    expect(toPlayerState(state, 1).buzzer.canBuzz).toBe(true);
    const held = run(game(), buzz(1));
    expect(run(held, { type: "buzzJudge", correct: false })).toBe(held);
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

it("a video's queue id is steady and out of the songs' range", () => {
  expect(partyVideoCardId("fS_LDSygYb4")).toBe(partyVideoCardId("fS_LDSygYb4"));
  expect(partyVideoCardId("fS_LDSygYb4")).toBeLessThan(-1e10);
  expect(Number.isSafeInteger(partyVideoCardId("aaaaaaaaaaa"))).toBe(true);
});
