import { describe, expect, it } from "vitest";
import { applyPartyCommand, initialPartyState, parsePartyCommand, settleSkipVote, skipVote, toDisplayState, toPlayerState, toQueueItem, type PartyGameState } from "./partyGame.ts";

type Command = Parameters<typeof applyPartyCommand>[1];
const clip = { kind: "video" as const, source: { type: "remote" as const, url: "https://naedist.animemusicquiz.com/a.webm" } };
const card = { id: 1, songId: 1, localVideoPath: null, localAudioPath: null, animethemesVideoUrl: null, animethemesAudioUrl: null,
  box: 1, streak: 0, nextReviewAt: new Date(), createdAt: new Date(), songTitle: "S", songTitleNative: "S", themeSlot: "OP1",
  artistId: 1, artistName: "A", animeId: 1, animeTitleEnglish: "Show", animeTitleRomaji: "Show", animeTitleNative: "Show",
  animeCoverImageUrl: null, animeYear: null, animeStudios: [], animeTags: [] } as never;

const run = (state: PartyGameState, ...commands: Command[]) => commands.reduce((at, command) => settleSkipVote(applyPartyCommand(at, command), at), state);
const vote = (playerId: number, on = true, song = 1): Command => ({ type: "skipVote", playerId, song, on });

/** A two-song game with this many connected phones, plus one player the host added by hand. */
function game(phones: number): PartyGameState {
  const joins = Array.from({ length: phones }, (_, i): Command[] => [
    { type: "playerJoin", name: `P${i + 1}`, claimId: null },
    { type: "playerConnection", id: i + 1, connected: true },
  ]).flat();
  const joined = run(initialPartyState(), ...joins, { type: "score", op: "add", name: "By hand" }, { type: "voteSkip", enabled: true });
  return applyPartyCommand(joined, { type: "load", cardIds: [1] }, { loaded: [toQueueItem(card, clip, "t1"), toQueueItem(card, clip, "t2")] });
}

/** The game with its first song revealed and the display part way through a 90 second clip. */
function playingAt(currentTime: number, extra: Partial<PartyGameState> = {}): PartyGameState {
  const state = run(game(1), { type: "play" }, { type: "reveal" });
  return { ...state, position: { token: "t1", currentTime, duration: 90, playing: true, blocked: false, elapsed: currentTime }, ...extra };
}

describe("skipping to the end of a song voted off", () => {
  it("plays the last seconds out before moving on, and closes the vote", () => {
    const voted = run(playingAt(40), vote(1));
    expect(voted).toMatchObject({ index: 0, skipping: true, seekTo: 87, seekSeq: 1, skipSeq: 1 });
    expect(skipVote(voted)).toBeNull();
    expect(run(voted, vote(1, false))).toBe(voted);
    expect(run(voted, { type: "next" })).toMatchObject({ index: 1, skipping: false, skipVotes: [] });
  });

  it("plays out the end of the part, not of the song", () => {
    const position = { ...playingAt(40).position!, part: { start: 30, end: 60 } };
    expect(run(playingAt(40, { position }), vote(1))).toMatchObject({ skipping: true, seekTo: 57 });
  });

  it("does not jump back when the song is already in its last seconds", () => {
    expect(run(playingAt(88), vote(1))).toMatchObject({ index: 0, skipping: true, seekTo: null, seekSeq: 0, skipSeq: 1 });
  });

  it("moves straight on when there is no end to play to", () => {
    const stale = { ...playingAt(40).position!, token: "other" };
    const cases: Partial<PartyGameState>[] = [{ position: null }, { position: stale }, { position: { ...playingAt(40).position!, duration: null } }, { playing: false }];
    for (const extra of cases) expect(run(playingAt(40, extra), vote(1))).toMatchObject({ index: 1, skipping: false, skipSeq: 1 });
  });

  it("is called off when the host goes back into the song", () => {
    const back = run(run(playingAt(40), vote(1)), { type: "seek", seconds: 10 });
    expect(back).toMatchObject({ skipping: false, skipVotes: [], index: 0 });
  });
});

describe("voting before the reveal", () => {
  const guessing = (phones: number) => {
    const state = run(game(phones), { type: "play" });
    return { ...state, position: { token: "t1", currentTime: 20, duration: 90, playing: true, blocked: false, elapsed: 20 } };
  };

  it("waits for the reveal, then skips with time left to read the answer", () => {
    const waiting = run(guessing(3), vote(1), vote(2));
    expect(waiting).toMatchObject({ index: 0, phase: "guessing", skipping: false, seekTo: null, skipVotes: [1, 2] });
    expect(toPlayerState(waiting, 1)).toMatchObject({ answer: null, skipVote: { voted: true, votes: 2, needed: 2 } });
    expect(run(waiting, { type: "reveal" })).toMatchObject({ index: 0, phase: "revealed", skipping: true, seekTo: 85, skipSeq: 1 });
  });

  it("carries a vote short of a majority past the reveal", () => {
    const revealed = run(guessing(3), vote(1), { type: "reveal" });
    expect(revealed).toMatchObject({ skipping: false, skipVotes: [1] });
    expect(run(revealed, vote(2))).toMatchObject({ skipping: true, seekTo: 87 });
  });

  it("can be taken back, and never follows the players to the next song", () => {
    expect(run(guessing(1), vote(1), vote(1, false), { type: "reveal" })).toMatchObject({ skipping: false, index: 0 });
    expect(run(guessing(1), vote(1), { type: "next" })).toMatchObject({ index: 1, skipVotes: [], skipping: false });
  });

  it("still shows the answer first when the song is paused", () => {
    expect(run({ ...guessing(1), playing: false }, vote(1), { type: "reveal" })).toMatchObject({ index: 0, phase: "revealed", skipping: true, seekTo: null });
  });

  it("is not offered on a video, which never reveals", () => {
    const state = guessing(1);
    const video = { ...state, queue: state.queue.map((item) => ({ ...item, video: { id: "v" } as never })) };
    expect(skipVote(video)).toBeNull();
  });
});

describe("vote to skip", () => {
  it("opens only when the host allows it", () => {
    expect(skipVote(run(game(3), { type: "voteSkip", enabled: false }))).toBeNull();
    expect(skipVote(run(game(3), { type: "reveal" }, { type: "voteSkip", enabled: false }))).toBeNull();
    expect(skipVote(run(game(3), { type: "reveal" }))).toEqual({ votes: [], needed: 2 });
  });

  it("skips on more than half the phones, not on exactly half", () => {
    const half = run(game(4), { type: "reveal" }, vote(1), vote(2));
    expect(half).toMatchObject({ index: 0, skipVotes: [1, 2] });
    expect(run(half, vote(3))).toMatchObject({ index: 1, phase: "guessing", skipVotes: [] });
    expect(run(game(1), { type: "reveal" }, vote(1)).index).toBe(1);
  });

  it("lets a vote be taken back, and ignores one meant for another song", () => {
    const voted = run(game(3), { type: "reveal" }, vote(1));
    expect(run(voted, vote(1, false)).skipVotes).toEqual([]);
    expect(run(voted, vote(2, true, 2))).toBe(voted);
  });

  it("counts only connected phones, so a phone leaving can settle it", () => {
    const voted = run(game(4), { type: "reveal" }, vote(1), vote(2));
    expect(run(voted, { type: "playerConnection", id: 4, connected: false }).index).toBe(1);
    expect(run(voted, { type: "playerConnection", id: 1, connected: false }).index).toBe(0);
  });

  it("shows the results once after the last song", () => {
    const done = run(game(1), { type: "next" }, { type: "reveal" }, vote(1, true, 2));
    expect(done.summaryVisible).toBe(true);
    expect(run(done, { type: "summary", visible: false }).summaryVisible).toBe(false);
  });

  it("shows everyone who voted, and survives End game", () => {
    const voted = run(game(3), { type: "reveal" }, vote(2));
    expect(toDisplayState(voted).skipVote).toEqual({ votes: [2], needed: 2 });
    expect(toPlayerState(voted, 2).skipVote).toEqual({ voted: true, votes: 1, needed: 2 });
    expect(run(voted, { type: "clear" })).toMatchObject({ voteSkip: true, skipVotes: [] });
  });

  it("is the host's to turn on, and never a host's vote to forge", () => {
    expect(parsePartyCommand({ type: "voteSkip", enabled: true })).toEqual({ type: "voteSkip", enabled: true });
    expect(parsePartyCommand({ type: "skipVote", playerId: 1, song: 1, on: true })).toHaveProperty("error");
  });
});

it("only the granted phone can skip directly, even before reveal with voting off", () => {
  const state = run(game(2), { type: "voteSkip", enabled: false }, { type: "skipGrant", id: 1, enabled: true });
  const skip = { type: "playerSkip", playerId: 1, song: 1 } as const;
  expect(toPlayerState(state, 1).skipVote?.direct).toBe(true);
  expect(toPlayerState(state, 2).skipVote).toBeNull();
  expect(run(state, vote(1), { ...skip, playerId: 2 }, { ...skip, song: 2 })).toBe(state);
  expect(run(state, { type: "skipGrant", id: 1, enabled: false }, skip).index).toBe(0);
  expect(run(state, { type: "playerConnection", id: 1, connected: false }, skip).index).toBe(0);
  expect(run(state, skip, { ...skip, song: 2 })).toMatchObject({ index: 1, skipGrants: [], summaryVisible: false });
});
