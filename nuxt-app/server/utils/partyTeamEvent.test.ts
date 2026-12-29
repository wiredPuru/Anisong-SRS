import { describe, expect, it } from "vitest";
import {
  applyPartyCommand, canBuzz, initialPartyState, parsePartyCommand, toDisplayState, toHostState, toPlayerState,
  type PartyCommand, type PartyGameState, type PartyInternalCommand, type PartyQueueItem,
} from "./partyGame.ts";
import { EMPTY_ANSWER_FACTS } from "./partyAnswerFacts.ts";
import { EMPTY_DETAILS } from "./partyLightning.ts";
import { DEFAULT_POINTS, type PartyMark } from "./partyPoints.ts";
import { songScorers } from "./partySessionLog.ts";
import { teamEventProgress, teamScore, winningTeams } from "./partyTeamEvent.ts";

const [MIKA, REN, YUI, AOI, KEN] = [1, 2, 3, 4, 5] as const;

const song = (n: number): PartyQueueItem => ({
  token: `t${n}`,
  cardId: n,
  clip: { kind: "video", source: { type: "local", path: `/lib/${n}.webm` } },
  details: EMPTY_DETAILS,
  answer: { animeTitleEnglish: "Show", animeTitleRomaji: "Show", animeTitleNative: "Show", songTitle: `Song ${n}`, artistName: "Artist", themeSlot: "OP1", coverImageUrl: null, facts: EMPTY_ANSWER_FACTS },
});
type Command = PartyCommand | PartyInternalCommand;
const run = (state: PartyGameState, ...commands: Command[]) => commands.reduce((held, command) => applyPartyCommand(held, command, { random: () => 0 }), state);
const mark = (id: number, what: Exclude<PartyMark, "own"> = "anime", on = true): Command => ({ type: "score", op: "mark", id, mark: what, on });
const add = (id: number, delta: number): Command => ({ type: "score", op: "adjust", id, delta });
const [NEXT, END, CONTINUE]: Command[] = [{ type: "next" }, { type: "teamEvent", op: "end" }, { type: "teamEvent", op: "continue" }];
const scores = (state: PartyGameState) => Object.fromEntries(state.scoreboard.players.map((p) => [p.name, p.score]));
const teams = (state: PartyGameState) => state.scoreboard.teams.map(({ id }) => teamScore(state.teamEvent!, id));
const tokens = (state: PartyGameState) => state.queue.map((item) => item.token);
const teamOf = (state: PartyGameState, id: number) => state.scoreboard.players.find((p) => p.id === id)!.teamId;

/** A game on song 1 with songs 2 and 3 waiting, an anime worth 2, and 12 points for Mika. */
function game(): PartyGameState {
  let state = initialPartyState();
  for (const name of ["Mika", "Ren", "Yui", "Aoi", "Ken"]) state = run(state, { type: "score", op: "add", name });
  state = run(state, { type: "points", points: { ...DEFAULT_POINTS, answers: { anime: 2, slot: 1, song: 1, artist: 1 }, other: { ...DEFAULT_POINTS.other, wrongBuzz: 3 } } });
  state = applyPartyCommand(state, { type: "load", cardIds: [1, 2, 3] }, { loaded: [song(1), song(2), song(3)] });
  return run(state, { type: "score", op: "set", id: MIKA, score: 12 }, { type: "play" });
}
/** Mika, Ren and Yui against Aoi and Ken. */
const opened = (state = game()) =>
  run(state, { type: "teamEventOpen", label: "Isekai", perTeam: 2, wanted: 2, teams: [{ name: "Foxes", members: [MIKA, REN, YUI] }, { name: "Owls", members: [AOI, KEN] }] });
const begin = (state: PartyGameState) => applyPartyCommand(state, { type: "teamEventBegin" }, { loaded: [song(11), song(12)] });
const started = () => begin(opened());

describe("team event scoring", () => {
  it("marks its songs in the host queue, played or not", () => {
    const rounds = toHostState(started()).queue.map(({ cardId, specialRound }) => [cardId, specialRound]);
    expect(rounds.filter(([, round]) => round === "team")).toEqual([[11, "team"], [12, "team"]]);
    expect(rounds.length).toBeGreaterThan(2);
  });

  it("counts a right answer once for the team, and in full for each member at the end", () => {
    const right = run(started(), mark(MIKA));
    expect(teams(right)).toEqual([2, 0]);
    expect(scores(right)).toEqual({ Mika: 12, Ren: 0, Yui: 0, Aoi: 0, Ken: 0 });
    const won = run(right, END);
    expect(won.teamEvent!.phase).toBe("winner");
    expect(scores(won).Mika).toBe(12);
    const paid = run(won, CONTINUE);
    expect(scores(paid)).toEqual({ Mika: 14, Ren: 2, Yui: 2, Aoi: 0, Ken: 0 });
    expect(paid.teamEvent!.results!.map(({ name, before, earned, after }) => `${name} ${before} + ${earned} = ${after}`)).toContain("Mika 12 + 2 = 14");
  });

  it("does not count the same answer again for a teammate", () => {
    const twice = run(started(), mark(MIKA), mark(REN));
    expect(teams(twice)).toEqual([2, 0]);
    expect(teams(run(twice, NEXT, mark(REN)))).toEqual([4, 0]);
  });

  it("lets different teams score on the same song", () => {
    expect(teams(run(started(), mark(MIKA), mark(AOI, "artist"), mark(KEN, "song"), mark(YUI, "slot")))).toEqual([3, 2]);
  });

  it("takes an answer back for the whole team, whichever member it is taken from", () => {
    const back = run(started(), mark(MIKA), mark(AOI, "artist"), mark(YUI, "anime", false));
    expect(teams(back)).toEqual([0, 1]);
    expect(back.marks.t11).toEqual({ [AOI]: { artist: 1 }, [KEN]: { artist: 1 } });
    expect(scores(run(back, END, CONTINUE))).toEqual({ Mika: 12, Ren: 0, Yui: 0, Aoi: 1, Ken: 1 });
  });

  it("gives plain points to the team, and takes them off again", () => {
    const given = run(started(), add(REN, 3));
    expect(teams(given)).toEqual([3, 0]);
    expect(scores(run(given, add(MIKA, -1), END, CONTINUE))).toMatchObject({ Mika: 14, Ren: 2, Yui: 2 });
    expect(teams(run(given, add(MIKA, -5)))).toEqual([-2, 0]);
  });

  it("gives a late joiner only what the team scored after they joined", () => {
    const joined = run(started(), mark(AOI), add(AOI, 1), { type: "score", op: "add", name: "Late" });
    expect(teamOf(joined, 6)).toBe(teamOf(joined, AOI));
    const after = run(joined, mark(6, "artist"));
    expect(teams(after)).toEqual([0, 4]);
    expect(scores(run(after, END, CONTINUE))).toMatchObject({ Aoi: 4, Ken: 4, Late: 1 });
    // What they never got is not taken from them either.
    expect(scores(run(after, mark(6, "anime", false), add(6, -1), END, CONTINUE))).toMatchObject({ Aoi: 1, Ken: 1, Late: 1 });
  });

  it("leaves a player who is moved with what they earned", () => {
    const moved = run(started(), mark(MIKA), { type: "score", op: "assign", id: YUI, teamId: teamOf(started(), AOI) }, mark(AOI, "artist"));
    expect(teams(moved)).toEqual([2, 1]);
    expect(scores(run(moved, END, CONTINUE))).toEqual({ Mika: 14, Ren: 2, Yui: 3, Aoi: 1, Ken: 1 });
    expect(scores(run(moved, mark(MIKA, "anime", false), END, CONTINUE))).toEqual({ Mika: 12, Ren: 0, Yui: 1, Aoi: 1, Ken: 1 });
  });

  it("logs points on the song they were given on, not when they are paid out", () => {
    const done = run(started(), mark(MIKA), NEXT, mark(AOI), NEXT, CONTINUE, CONTINUE);
    const log = songScorers(done);
    expect(log.get("t11")!.map(({ name, points }) => [name, points])).toEqual([["Mika", 2], ["Ren", 2], ["Yui", 2]]);
    expect(log.get("t12")!.map(({ name, points }) => [name, points])).toEqual([["Aoi", 2], ["Ken", 2]]);
  });

  it("shows only the teams on the display", () => {
    const display = toDisplayState(run(started(), mark(AOI)));
    expect(display.scoreboard!.map(({ name, score }) => [name, score])).toEqual([["Owls", 2], ["Foxes", 0]]);
    expect(JSON.stringify(display.scoreboard)).not.toContain("12");
    expect(display.roundPoints).toEqual([]);
  });

  it("keeps scores still once they are paid out, and the event's songs after it", () => {
    const paid = run(started(), mark(MIKA), END, CONTINUE);
    expect(run(paid, mark(MIKA, "anime", false), mark(AOI), add(AOI, 1))).toBe(paid);
    const back = run(paid, CONTINUE, { type: "previous" });
    expect(scores(run(back, mark(MIKA, "anime", false)))).toEqual(scores(paid));
  });
});

describe("winners", () => {
  const winners = (state: PartyGameState) => winningTeams(state.teamEvent!, state.scoreboard.teams).length;
  it("names every team on the best score, and none without a point", () => {
    expect(winners(run(started(), mark(MIKA), END))).toBe(1);
    expect(winners(run(started(), mark(MIKA), NEXT, mark(AOI), END))).toBe(2);
    expect(winners(run(started(), END))).toBe(0);
  });
});

describe("team event buzzing", () => {
  const buzz = (playerId: number): Command => ({ type: "buzz", playerId });
  it("locks out only the player who was wrong, for the song and at no cost", () => {
    const timed = { ...started(), options: { ...started().options, buzzLock: { mode: "time" as const, seconds: 1 } } };
    const wrong = run(timed, buzz(MIKA), { type: "play" });
    expect(wrong.playing).toBe(true);
    expect([MIKA, REN, AOI].map((id) => canBuzz(wrong, id))).toEqual([false, true, true]);
    expect(teams(wrong)).toEqual([0, 0]);
    expect(scores(run(wrong, END, CONTINUE)).Mika).toBe(12);
    expect(canBuzz(run(wrong, NEXT), MIKA)).toBe(true);
  });

  it("plays on once a teammate's answer is marked, so others can still score", () => {
    const right = run(started(), buzz(REN), mark(MIKA));
    expect(right).toMatchObject({ playing: true, phase: "guessing", buzz: { playerId: null } });
    expect(canBuzz(right, AOI)).toBe(true);
  });

  it("is off before the songs and after them", () => {
    const before = opened({ ...game(), buzzerEnabled: true });
    expect(canBuzz(before, MIKA)).toBe(false);
    expect(canBuzz(run(started(), END), MIKA)).toBe(false);
  });
});

describe("around the event", () => {
  it("plays its songs ahead of the queue, then carries on where that left off", () => {
    const state = started();
    expect(tokens(state)).toEqual(["t1", "t11", "t12", "t2", "t3"]);
    expect(state).toMatchObject({ index: 1, playing: true, buzzerEnabled: true });
    expect(teamEventProgress(state.teamEvent!, state.queue, state.index)).toEqual({ number: 1, total: 2 });
    const over = run(state, NEXT, NEXT);
    expect(over).toMatchObject({ index: 2, playing: false, teamEvent: { phase: "winner" } });
    expect(run(over, NEXT, { type: "play" })).toBe(over);
    const back = run(over, CONTINUE, CONTINUE);
    expect(back).toMatchObject({ index: 3, phase: "guessing", playing: true, teamEvent: null, buzzerEnabled: false });
  });

  it("drops the songs left when ended early, and keeps the points", () => {
    const back = run(started(), mark(AOI), END, CONTINUE, CONTINUE);
    expect(tokens(back)).toEqual(["t1", "t11", "t2", "t3"]);
    expect(back.queue[back.index]!.token).toBe("t2");
    expect(scores(back)).toMatchObject({ Aoi: 2, Ken: 2 });
  });

  it("leaves the endless settings and the songs it had ready alone", () => {
    const endless = { difficulties: null, downloadedOnly: true, popularity: "any" as const, outsideLibrary: false, scope: { type: "all" as const }, filtered: true };
    const before = { ...game(), endless };
    expect(begin(opened(before)).endless).toBe(endless);
    const back = run(begin(opened(before)), END, CONTINUE, CONTINUE);
    expect(back.endless).toBe(endless);
    expect(tokens(back).slice(back.index)).toEqual(["t2", "t3"]);
    // Changing them during the event only touches endless songs still waiting.
    const changed = run(begin(opened(before)), { type: "endless", config: { ...endless, downloadedOnly: false } });
    expect(tokens(changed)).toEqual(["t1", "t11", "t12"]);
  });

  it("puts songs the host adds behind the event's", () => {
    const added = applyPartyCommand(started(), { type: "load", cardIds: [9], append: true, position: "next" }, { loaded: [song(9)] });
    expect(tokens(added)).toEqual(["t1", "t11", "t12", "t9", "t2", "t3"]);
  });

  it("carries on from where it was when called off before the start", () => {
    const off = run(opened(), END);
    expect(off).toMatchObject({ index: 0, playing: true, teamEvent: null });
    expect(off.scoreboard.teams).toEqual([]);
  });

  it("brings back the teams the host had made, and AMQ mode", () => {
    const before = run(game(), { type: "score", op: "teamAdd", name: "Regulars" }, { type: "score", op: "assign", id: KEN, teamId: 1 }, { type: "typing", enabled: true });
    const during = begin(opened(before));
    expect(during).toMatchObject({ typingEnabled: false, buzzerEnabled: true });
    const after = run(during, END, CONTINUE, CONTINUE);
    expect(after.scoreboard.teams).toEqual([{ id: 1, name: "Regulars" }]);
    expect([teamOf(after, KEN), teamOf(after, MIKA), after.typingEnabled]).toEqual([1, null, true]);
  });

  it("still pays out when a new game is started over it", () => {
    const fresh = run(run(started(), mark(AOI)), { type: "clear" });
    expect(fresh).toMatchObject({ teamEvent: null, index: -1 });
    expect(scores(fresh)).toMatchObject({ Mika: 12, Aoi: 2, Ken: 2 });
  });

  it("refuses what would break it, and seats a phone only once it is connected", () => {
    const state = started();
    for (const command of [{ type: "typing", enabled: true }, { type: "stake", config: null }, { type: "summary", visible: true }, { type: "score", op: "reset" }, { type: "previous" }, { type: "jump", index: 4 }] as Command[]) {
      expect(run(state, command), command.type).toBe(state);
    }
    const waiting = run(state, { type: "playerJoin", name: "Phone", claimId: null });
    expect(teamOf(waiting, 6)).toBeNull();
    expect(teamOf(run(waiting, { type: "playerConnection", id: 6, connected: true }), 6)).toBe(teamOf(state, AOI));
  });

  it("reads the host's commands", () => {
    expect(parsePartyCommand({ type: "teamEvent", op: "end" })).toEqual({ type: "teamEvent", op: "end" });
    expect(parsePartyCommand({ type: "teamEvent", op: "begin" })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "score", op: "teamRename", id: 2, name: " Owls " })).toEqual({ type: "score", op: "teamRename", id: 2, name: "Owls" });
    expect(run(started(), { type: "score", op: "teamRename", id: teamOf(started(), AOI)!, name: "Bats" }).scoreboard.teams[1]!.name).toBe("Bats");
  });
});

describe("the teams before the start", () => {
  const phones = (state: PartyGameState) => ({ ...state, scoreboard: { ...state.scoreboard, players: state.scoreboard.players.map((p) => ({ ...p, phone: p.id !== KEN && p.id !== AOI, connected: true })) } });
  const name = (playerId: number, given: string): Command => ({ type: "teamName", playerId, name: given });
  const names = (state: PartyGameState) => state.scoreboard.teams.map((t) => t.name);

  it("lets one phone in each team name it, once and in time", () => {
    const state = opened(phones(game()));
    // The second team has no phone, so nobody is asked.
    expect(Object.values(state.teamEvent!.captains)).toEqual([MIKA]);
    expect(run(state, name(REN, "Mine"))).toBe(state);
    expect(run(state, name(MIKA, "owls"))).toBe(state);
    const named = run(state, name(MIKA, "Best Girls"));
    expect(names(named)).toEqual(["Best Girls", "Owls"]);
    expect(named.teamEvent!.namingUntil).toBeNull();
    expect(names(run(named, name(MIKA, "Again")))).toEqual(["Best Girls", "Owls"]);
    expect(names(run(state, { type: "teamNamingOver" }, name(MIKA, "Late")))).toEqual(["Foxes", "Owls"]);
  });

  it("passes the naming on when the captain is moved or removed", () => {
    const state = opened(phones(game()));
    const teamId = state.teamEvent!.id;
    expect(run(state, { type: "score", op: "assign", id: MIKA, teamId: teamId + 1 }).teamEvent!.captains).toEqual({ [teamId]: REN });
    expect(run(state, { type: "score", op: "remove", id: MIKA }).teamEvent!.captains).toEqual({ [teamId]: REN });
  });

  it("redraws the teams only before the start", () => {
    const teams = [{ name: "A", members: [MIKA, AOI] }, { name: "B", members: [REN, YUI, KEN] }];
    const again = run(opened(), { type: "teamEventTeams", teams });
    expect(teamOf(again, AOI)).toBe(teamOf(again, MIKA));
    expect(names(again)).toEqual(["A", "B"]);
    expect(run(started(), { type: "teamEventTeams", teams })).toMatchObject({ scoreboard: { teams: [{ name: "Foxes" }, { name: "Owls" }] } });
  });
});

describe("what each screen is told", () => {
  it("shows team scores and progress everywhere, and marks only to the host", () => {
    const state = run(started(), { type: "score", op: "mark", id: MIKA, mark: "anime", on: true });
    const id = state.teamEvent!.id;
    const display = toDisplayState(state).teamEvent!;
    expect(display).toMatchObject({ phase: "playing", progress: { number: 1 }, teams: [{ id, color: 0, name: "Foxes" }, { id: id + 1, color: 1, name: "Owls" }] });
    expect(display.teams[0]!.score).toBeGreaterThan(0);
    expect(display).not.toHaveProperty("marks");
    expect(toHostState(state).teamEvent!.marks).toEqual({ [id]: { anime: display.teams[0]!.score } });
    expect(toPlayerState(state, REN).teamEvent).toMatchObject({ teamId: id, namingMs: null });
  });

  it("asks only the captain for a name, for the time left", () => {
    const joined = game();
    const players = joined.scoreboard.players.map((p) => ({ ...p, phone: p.id === MIKA, connected: true }));
    const state = opened({ ...joined, scoreboard: { ...joined.scoreboard, players } });
    const until = state.teamEvent!.namingUntil!;
    expect(toPlayerState(state, MIKA, until - 5000).teamEvent).toMatchObject({ namingMs: 5000, drawMs: 0 });
    expect(toPlayerState(state, REN, until - 5000).teamEvent!.namingMs).toBeNull();
    expect(toDisplayState(state).teamEvent!.teams[0]!.captain).toBe("Mika");
  });
});
