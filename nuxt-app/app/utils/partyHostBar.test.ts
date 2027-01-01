import { describe, expect, it } from "vitest";
import type { PartyHostState } from "~/composables/usePartyHost";
import { buzzMarks, buzzToScore, hostBarStatus, hostMainStep } from "./partyHostBar";
import { sampleHostState } from "./testing/partyHostState";

const player = (id: number, name: string) => ({ id, name, score: 0, teamId: null, phone: true, connected: true }) as PartyHostState["scoreboard"]["players"][number];
const scoreboard = { players: [player(1, "Mika"), player(2, "Jon")], teams: [], nextTeamId: 1, visible: false };
const song = sampleHostState().queue[0]!;
const buzz = { playerId: null, waiting: [], lockedOut: [], winnerId: null };
const event = (phase: string, marks = {}) =>
  ({ phase, error: null, marks, teams: [{ id: 7, members: [{ id: 1, name: "Mika" }, { id: 2, name: "Jon" }] }] }) as unknown as PartyHostState["teamEvent"];
const step = (overrides: Partial<PartyHostState>) => hostMainStep(sampleHostState({ queue: [song, song], ...overrides }));

describe("hostMainStep", () => {
  it("follows a song from start to the next one", () => {
    expect(step({ playing: false, position: null })).toMatchObject({ id: "play", command: { type: "play" } });
    expect(step({})).toMatchObject({ id: "reveal", command: { type: "reveal" } });
    expect(step({ playing: false })).toMatchObject({ id: "reveal" });
    expect(step({ phase: "revealed" })).toMatchObject({ id: "next", command: { type: "next" } });
    expect(step({ phase: "revealed", index: 1 })).toMatchObject({ id: "end" });
  });

  it("offers wrong while someone answers, and reveal again after", () => {
    expect(step({ playing: false, buzz: { ...buzz, playerId: 1 } })).toMatchObject({ id: "wrong", command: { type: "play" } });
    expect(step({ buzz: { ...buzz, winnerId: 1 } })).toMatchObject({ id: "reveal" });
    expect(step({ phase: "revealed", buzz: { ...buzz, playerId: 1 } })).toMatchObject({ id: "next" });
  });

  it("asks a video for its next question", () => {
    expect(step({ queue: [{ ...song, video: true }] })).toMatchObject({ id: "question", command: { type: "newRound" } });
  });

  it("waits for a draw and moves a finished team event on", () => {
    expect(step({ teamEvent: event("intro") })).toBeNull();
    expect(step({ teamEvent: event("winner") })).toMatchObject({ id: "event", command: { type: "teamEvent", op: "continue" } });
    expect(step({ teamEvent: event("playing"), phase: "revealed", index: 1 })).toMatchObject({ id: "next" });
  });

  it("takes the results back, and has nothing to do without a game", () => {
    expect(step({ summaryVisible: true, phase: "revealed" })).toMatchObject({ id: "resume", command: { type: "summary", visible: false } });
    expect(step({ index: -1, queue: [] })).toBeNull();
  });
});

describe("buzzToScore", () => {
  it("names who is answering and who is next, then whoever was right", () => {
    expect(buzzToScore(sampleHostState({ scoreboard }))).toBeNull();
    expect(buzzToScore(sampleHostState({ scoreboard, buzz: { ...buzz, playerId: 1, waiting: [2, 9] } }))).toEqual({ id: 1, name: "Mika", answering: true, next: ["Jon"] });
    expect(buzzToScore(sampleHostState({ scoreboard, buzz: { ...buzz, winnerId: 2 } }))).toEqual({ id: 2, name: "Jon", answering: false, next: [] });
  });

  it("drops a player who was removed", () => {
    expect(buzzToScore(sampleHostState({ scoreboard, buzz: { ...buzz, winnerId: 9 } }))).toBeNull();
  });
});

describe("buzzMarks", () => {
  it("reads the player's marks, or the team's in a team event", () => {
    const on = (state: PartyHostState) => buzzMarks(state, 1).filter((item) => item.on).map((item) => item.mark);
    expect(on(sampleHostState({ marks: { 1: { anime: 1, own: 1 } } }))).toEqual(["anime"]);
    expect(on(sampleHostState({ marks: { 1: { anime: 1 } }, teamEvent: event("playing", { 7: { song: 1 } }) }))).toEqual(["song"]);
  });
});

describe("hostBarStatus", () => {
  it("says where the song is and who is ready", () => {
    expect(hostBarStatus(sampleHostState())).toBe("Guessing");
    expect(hostBarStatus(sampleHostState({ playing: false }))).toBe("Paused");
    expect(hostBarStatus(sampleHostState({ phase: "revealed", summaryVisible: true }))).toBe("Game over");
    expect(hostBarStatus(sampleHostState({ scoreboard, typingEnabled: true, typedReady: [1], skipVote: { votes: [2], needed: 2 } as PartyHostState["skipVote"] }))).toBe("Guessing · 1 of 2 answers in · 1 of 2 votes to skip");
  });
});
