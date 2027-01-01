import { describe, expect, it } from "vitest";
import {
  applyPartyCommand,
  initialPartyState,
  parsePartyCommand,
  toDisplayState,
  toHostState,
  toPlayerState,
  type PartyCommand,
  type PartyGameState,
  type PartyQueueItem,
} from "./partyGame.ts";
import { EMPTY_ANSWER_FACTS } from "./partyAnswerFacts.ts";
import { EMPTY_DETAILS } from "./partyLightning.ts";
import { currentSession, sessionCsv, songScorers } from "./partySessionLog.ts";

const MIKA = 1;
const REN = 2;

function item(n: number, loot?: PartyQueueItem["loot"]): PartyQueueItem {
  return {
    token: `t${n}`,
    cardId: n,
    clip: { kind: "video", source: { type: "local", path: `/lib/${n}.webm` } },
    details: EMPTY_DETAILS,
    answer: { animeTitleEnglish: "Show", animeTitleRomaji: "Show", animeTitleNative: "Show", songTitle: `Song ${n}`, artistName: "Artist", themeSlot: "OP1", coverImageUrl: null, facts: EMPTY_ANSWER_FACTS },
    ...(loot && { loot }),
  };
}

const run = (state: PartyGameState, ...commands: PartyCommand[]) => commands.reduce((held, command) => applyPartyCommand(held, command), state);
const mark = (id: number, on = true): PartyCommand => ({ type: "score", op: "mark", id, mark: "anime", on });
const add = (id: number, delta: number): PartyCommand => ({ type: "score", op: "adjust", id, delta });
const REVEAL: PartyCommand = { type: "reveal" };
const NEXT: PartyCommand = { type: "next" };

/** Two songs, the first one Mika's card. */
function quiz(bonus = 3): PartyGameState {
  let state = initialPartyState();
  for (const name of ["Mika", "Ren"]) state = applyPartyCommand(state, { type: "playerJoin", name, claimId: null });
  state = applyPartyCommand(state, { type: "load", cardIds: [1, 2] }, { loaded: [item(1, { playerId: MIKA, bonus }), item(2)] });
  return run(state, { type: "play" });
}
const scores = (state: PartyGameState) => state.scoreboard.players.map((p) => p.score);

describe("the own-card bonus", () => {
  it("waits for the reveal, then comes once and by itself", () => {
    const right = run(quiz(), mark(MIKA));
    expect(scores(right)).toEqual([1, 0]);
    const shown = run(right, REVEAL);
    expect(scores(shown)).toEqual([4, 0]);
    expect(toDisplayState(shown).roundPoints).toMatchObject([{ name: "Mika", points: 4, marks: ["anime", "own"] }]);
    expect(scores(run(shown, add(MIKA, 1), { type: "pause" }))).toEqual([5, 0]);
  });

  it("is only for the owner, and only when they score", () => {
    expect(scores(run(quiz(), mark(REN), REVEAL))).toEqual([0, 1]);
    expect(scores(run(quiz(), REVEAL, NEXT, mark(MIKA), REVEAL))).toEqual([1, 0]);
    expect(scores(run(quiz(), add(MIKA, -1), REVEAL))).toEqual([-1, 0]);
    expect(run(quiz(0), mark(MIKA), REVEAL).marks.t1![MIKA]).toEqual({ anime: 1 });
  });

  it("comes with points given after the reveal, and goes with them", () => {
    const given = run(quiz(), REVEAL, add(MIKA, 1));
    expect(scores(given)).toEqual([4, 0]);
    expect(scores(run(given, add(MIKA, -1)))).toEqual([0, 0]);
    expect(scores(run(quiz(), REVEAL, mark(MIKA), mark(MIKA, false)))).toEqual([0, 0]);
  });

  it("is paid when the host moves on without a reveal", () => {
    const moved = run(quiz(), mark(MIKA), NEXT);
    expect([scores(moved), moved.index]).toEqual([[4, 0], 1]);
    expect(songScorers(currentSession(moved)).get("t1")).toMatchObject([{ name: "Mika", points: 4, parts: [{ mark: "anime", points: 1 }, { mark: "own", points: 3 }] }]);
    expect(scores(run(quiz(), NEXT))).toEqual([0, 0]);
  });

  it("is neither lost nor paid again when the song comes back", () => {
    const back = run(quiz(), mark(MIKA), REVEAL, NEXT, { type: "previous" }, REVEAL);
    expect(scores(back)).toEqual([4, 0]);
    expect(scores(run(back, add(MIKA, 1)))).toEqual([5, 0]);
  });

  it("survives another clip for the same song", () => {
    const shown = run(quiz(), mark(MIKA), REVEAL);
    const { loot } = shown.queue[0]!;
    const swapped = applyPartyCommand(shown, { type: "queueClip", index: 0 }, { loaded: [{ ...item(1, loot), token: "again" }] });
    expect(scores(run(swapped, { type: "pause" }))).toEqual([4, 0]);
    const early = applyPartyCommand(run(quiz(), mark(MIKA)), { type: "changeSource" }, { loaded: [{ ...item(1, loot), token: "again" }] });
    expect(scores(early)).toEqual([1, 0]);
    expect(scores(run(early, REVEAL))).toEqual([4, 0]);
  });

  it("is not multiplied by a stake", () => {
    const staked = run(quiz(), { type: "stake", config: { multiplier: 2, risk: false, playerId: null } }, mark(MIKA), REVEAL);
    expect(scores(staked)).toEqual([5, 0]);
  });

  it("leaves a typed-in score and a reset alone", () => {
    const shown = run(quiz(), mark(MIKA), REVEAL);
    expect(scores(run(shown, { type: "score", op: "set", id: MIKA, score: 9 }, { type: "pause" }))).toEqual([9, 0]);
    expect(scores(run(shown, { type: "score", op: "reset" }, { type: "pause" }))).toEqual([0, 0]);
  });

  it("cannot be given by hand", () => {
    expect(parsePartyCommand({ type: "score", op: "mark", id: MIKA, mark: "own", on: true })).toHaveProperty("error");
  });

  it("has its own column in the export", () => {
    const [header, row] = sessionCsv(run(quiz(), mark(MIKA), REVEAL).session).split("\r\n").map((line) => line.split(","));
    expect(row![header!.indexOf("Own card points")]).toBe("3");
    expect(row![header!.indexOf("Other points")]).toBe("");
  });
});

describe("whose card it is", () => {
  it("is the host's to see at once and everyone else's at the reveal", () => {
    const hidden = quiz();
    expect(toHostState(hidden).queue.map(({ lootOwner }) => lootOwner)).toEqual(["Mika", null]);
    expect(toHostState(hidden).queue.map(({ specialRound }) => specialRound)).toEqual(["loot", null]);
    expect([toDisplayState(hidden).lootOwner, toPlayerState(hidden, REN).lootOwner]).toEqual([null, null]);
    const shown = run(hidden, REVEAL);
    expect([toDisplayState(shown).lootOwner, toPlayerState(shown, REN).lootOwner]).toEqual(["Mika", "Mika"]);
  });

  it("is nobody's once the owner was removed", () => {
    const gone = run(quiz(), { type: "score", op: "remove", id: MIKA }, REVEAL);
    expect([toHostState(gone).queue[0]!.lootOwner, toDisplayState(gone).lootOwner]).toEqual([null, null]);
  });
});
