import { describe, expect, it } from "vitest";
import {
  applyPartyCommand,
  initialPartyState,
  parsePartyCommand,
  pointsFor,
  scoreRows,
  toDisplayState,
  toPlayerState,
  toQueueItem,
  type PartyCommand,
  type PartyGameState,
} from "./partyGame.ts";
import { DEFAULT_POINTS } from "./partyPoints.ts";

const clip = { kind: "video" as const, source: { type: "remote" as const, url: "https://naedist.animemusicquiz.com/a.webm" } };
const card = { id: 1, songId: 1, localVideoPath: null, localAudioPath: null, animethemesVideoUrl: null, animethemesAudioUrl: null,
  box: 1, streak: 0, nextReviewAt: new Date(), createdAt: new Date(), songTitle: "S", songTitleNative: "S", themeSlot: "OP1",
  artistId: 1, artistName: "A", animeId: 1, animeTitleEnglish: "Show", animeTitleRomaji: "Show", animeTitleNative: "Show",
  animeCoverImageUrl: null, animeYear: null, animeStudios: [], animeTags: [] } as never;

function run(state: PartyGameState, ...commands: PartyCommand[]): PartyGameState {
  return commands.reduce((current, command) => applyPartyCommand(current, command), state);
}

function game(): PartyGameState {
  const start = run(
    initialPartyState(),
    { type: "score", op: "add", name: "Aki" },
    { type: "score", op: "add", name: "Bea" },
  );
  return applyPartyCommand(start, { type: "load", cardIds: [1] }, { loaded: [toQueueItem(card, clip, "t1"), toQueueItem(card, clip, "t2")] });
}

const score = (state: PartyGameState, id: number) => state.scoreboard.players.find((p) => p.id === id)!.score;

describe("stakes", () => {
  it("multiplies for the challenged player only", () => {
    const staked = run(game(), { type: "stake", config: { multiplier: 2, risk: false, playerId: 1 } });
    expect(pointsFor(staked, 1)).toBe(2);
    expect(pointsFor(staked, 2)).toBe(1);
  });

  it("applies to whoever scores when no player is named", () => {
    expect(pointsFor(run(game(), { type: "stake", config: { multiplier: 4, risk: true, playerId: null } }), 2)).toBe(4);
  });

  it("scores a correct buzz at the multiple", () => {
    const state = run(
      game(),
      { type: "buzzer", enabled: true },
      { type: "stake", config: { multiplier: 3, risk: true, playerId: 1 } },
      { type: "play" },
    );
    const buzzed = applyPartyCommand(state, { type: "buzz", playerId: 1 });
    expect(score(applyPartyCommand(buzzed, { type: "score", op: "mark", id: 1, mark: "anime", on: true }), 1)).toBe(3);
  });

  it("charges the same multiple for a wrong buzz under Hyper Risk, but not for a plain challenge", () => {
    const buzz = (risk: boolean, playerId: number) => {
      const state = run(game(), { type: "buzzer", enabled: true }, { type: "stake", config: { multiplier: 3, risk, playerId: 1 } }, { type: "play" });
      return applyPartyCommand(applyPartyCommand(state, { type: "buzz", playerId }), { type: "play" });
    };
    expect(score(buzz(true, 1), 1)).toBe(-3);
    expect(score(buzz(false, 1), 1)).toBe(0);
    expect(score(buzz(true, 2), 2)).toBe(0);
  });

  it("clears on the next song and shows only the player's name on the display", () => {
    const staked = run(game(), { type: "stake", config: { multiplier: 2, risk: false, playerId: 1 } });
    expect(toDisplayState(staked).stake).toEqual({ multiplier: 2, risk: false, player: "Aki" });
    expect(run(staked, { type: "next" }).stake).toBeNull();
  });

  it("rejects a bad multiplier", () => {
    expect(parsePartyCommand({ type: "stake", config: { multiplier: 5, risk: false, playerId: null } })).toHaveProperty("error");
    expect(parsePartyCommand({ type: "stake", config: { multiplier: 2, risk: false, playerId: null } })).toHaveProperty("type", "stake");
  });
});

describe("teams", () => {
  it("sums members under a team and lists unteamed players alone", () => {
    const state = run(
      initialPartyState(),
      { type: "score", op: "add", name: "Aki" },
      { type: "score", op: "add", name: "Bea" },
      { type: "score", op: "add", name: "Cid" },
      { type: "score", op: "teamAdd", name: "Reds" },
      { type: "score", op: "assign", id: 1, teamId: 1 },
      { type: "score", op: "assign", id: 2, teamId: 1 },
      { type: "score", op: "adjust", id: 1, delta: 2 },
      { type: "score", op: "adjust", id: 2, delta: 3 },
      { type: "score", op: "adjust", id: 3, delta: 4 },
    );
    expect(scoreRows(state)).toEqual([
      {
        id: -1,
        name: "Reds",
        score: 5,
        members: ["Aki", "Bea"],
        memberRows: [
          { id: 2, name: "Bea", score: 3 },
          { id: 1, name: "Aki", score: 2 },
        ],
      },
      { id: 3, name: "Cid", score: 4 },
    ]);
  });

  it("frees members when a team is removed, and ignores duplicate names and unknown teams", () => {
    const base = run(
      initialPartyState(),
      { type: "score", op: "add", name: "Aki" },
      { type: "score", op: "teamAdd", name: "Reds" },
      { type: "score", op: "assign", id: 1, teamId: 1 },
    );
    expect(applyPartyCommand(base, { type: "score", op: "teamAdd", name: "reds" })).toBe(base);
    expect(applyPartyCommand(base, { type: "score", op: "assign", id: 1, teamId: 9 })).toBe(base);
    const removed = applyPartyCommand(base, { type: "score", op: "teamRemove", id: 1 });
    expect(removed.scoreboard.players[0]!.teamId).toBeNull();
    expect(scoreRows(removed).map((row) => row.name)).toEqual(["Aki"]);
  });
});

describe("multiple choice answers", () => {
  const withChoices = () =>
    applyPartyCommand(game(), { type: "choices", enabled: true }, {
      choices: { category: "artist", question: "Who?", options: ["Other", "Show", "Third", "Fourth"], correct: 1, guess: null, source: "claude" },
    });

  it("lets a pick be changed until the reveal, and rejects late or out-of-range ones", () => {
    const first = applyPartyCommand(withChoices(), { type: "choicePick", playerId: 1, pick: 0 });
    expect(first.choicePicks).toEqual({ 1: 0 });
    expect(applyPartyCommand(first, { type: "choicePick", playerId: 1, pick: 0 })).toBe(first);
    const changed = applyPartyCommand(first, { type: "choicePick", playerId: 1, pick: 1 });
    expect(changed.choicePicks).toEqual({ 1: 1 });
    const revealed = applyPartyCommand(changed, { type: "reveal" });
    expect(applyPartyCommand(revealed, { type: "choicePick", playerId: 1, pick: 0 })).toBe(revealed);
    expect(applyPartyCommand(withChoices(), { type: "choicePick", playerId: 1, pick: 9 }).choicePicks).toEqual({});
  });

  it("awards everyone who picked the right option when the song is revealed, at the stake's multiple", () => {
    const picked = run(
      withChoices(),
      { type: "stake", config: { multiplier: 2, risk: false, playerId: 1 } },
    );
    const answered = applyPartyCommand(applyPartyCommand(picked, { type: "choicePick", playerId: 1, pick: 1 }), { type: "choicePick", playerId: 2, pick: 1 });
    const revealed = applyPartyCommand(answered, { type: "reveal" });
    expect(score(revealed, 1)).toBe(2);
    expect(score(revealed, 2)).toBe(1);
  });

  it("scores nothing for a wrong pick and hides the right option from phones until the reveal", () => {
    const answered = applyPartyCommand(withChoices(), { type: "choicePick", playerId: 1, pick: 0 });
    const revealed = applyPartyCommand(answered, { type: "reveal" });
    expect(score(revealed, 1)).toBe(0);
    expect(toPlayerState(answered, 1).choices).toEqual({ question: "Who?", options: ["Other", "Show", "Third", "Fourth"], guess: null, picked: 0, correct: null, right: null, result: null, scoring: null });
    expect(toPlayerState(revealed, 1).choices?.correct).toBe(1);
  });

  it("clears the picks when the song changes", () => {
    const answered = applyPartyCommand(withChoices(), { type: "choicePick", playerId: 1, pick: 0 });
    expect(applyPartyCommand(answered, { type: "next" }).choicePicks).toEqual({});
  });

  it("waits for the options, keeps the category, and ignores options that arrive too late", () => {
    const choices = { category: "studio" as const, question: "Which?", options: ["A", "B"], correct: 0, guess: null, source: "claude" as const };
    const waiting = applyPartyCommand(game(), { type: "choices", enabled: true, category: "studio" });
    expect(waiting).toMatchObject({ choicesLoading: true, choices: null, choiceCategory: "studio" });
    expect(applyPartyCommand(waiting, { type: "choicesReady", choices })).toMatchObject({ choicesLoading: false, choices });
    for (const type of ["reveal", "next"] as const) {
      const moved = applyPartyCommand(waiting, { type });
      expect(moved.choicesLoading).toBe(false);
      expect(applyPartyCommand(moved, { type: "choicesReady", choices })).toBe(moved);
    }
    const closed = applyPartyCommand(waiting, { type: "choices", enabled: false });
    expect(closed).toMatchObject({ choicesLoading: false, choices: null, choiceCategory: "studio" });
  });

  it("never sends the display which option is right", () => {
    expect(toDisplayState(withChoices(), null).choices).toEqual({ question: "Who?", options: ["Other", "Show", "Third", "Fourth"] });
  });

  it("accepts only known categories", () => {
    expect(parsePartyCommand({ type: "choices", enabled: true, category: "year" })).toEqual({ type: "choices", enabled: true, category: "year" });
    expect(parsePartyCommand({ type: "choices", enabled: true, category: "secret" })).toHaveProperty("error");
  });

  it("takes a number on the phones, lets them change it until the reveal, and gives the closest a point", () => {
    const choices = { category: "year" as const, question: "What year?", options: [], correct: 2013, guess: { min: 1960, max: 2026, start: 2010 }, source: null };
    const asked = applyPartyCommand(game(), { type: "choices", enabled: true, category: "year" }, { choices });
    expect(toDisplayState(asked, null).choices).toEqual({ question: "What year?", options: [] });
    expect(applyPartyCommand(asked, { type: "choicePick", playerId: 1, pick: 1900 })).toBe(asked);
    const one = applyPartyCommand(asked, { type: "choicePick", playerId: 1, pick: 2014 });
    const changed = applyPartyCommand(one, { type: "choicePick", playerId: 1, pick: 2010 });
    expect(changed.choicePicks).toEqual({ 1: 2010 });
    expect(applyPartyCommand(applyPartyCommand(changed, { type: "reveal" }), { type: "choicePick", playerId: 1, pick: 2014 }).choicePicks).toEqual({ 1: 2010 });
    const both = applyPartyCommand(one, { type: "choicePick", playerId: 2, pick: 2010 });
    expect(JSON.stringify(toPlayerState(both, 1))).not.toContain("2013");
    const revealed = applyPartyCommand(both, { type: "reveal" });
    expect(toPlayerState(revealed, 1).choices).toMatchObject({ picked: 2014, correct: 2013, right: true, result: "closest" });
    expect(toPlayerState(revealed, 2)).toMatchObject({ choices: { right: false }, earned: null });
    expect(toPlayerState(revealed, 1).earned).toMatchObject({ points: 1 });
  });

  it("gives more for right on, and only the best of what a guess qualifies for", () => {
    const choices = { category: "score" as const, question: "?", options: [], correct: 80, guess: { min: 1, max: 100, start: 70 }, source: null };
    const rules = { exact: 5, closest: 3, near: 1, within: 4 };
    const reveal = (picks: number[], numbers = rules) => {
      const base = run(game(), { type: "score", op: "add", name: "Cid" }, { type: "points", points: { ...DEFAULT_POINTS, numbers: { ...DEFAULT_POINTS.numbers, score: numbers } } });
      const asked = applyPartyCommand(base, { type: "choices", enabled: true, category: "score" }, { choices });
      const picked = picks.reduce((at, pick, i) => applyPartyCommand(at, { type: "choicePick", playerId: i + 1, pick }), asked);
      const done = applyPartyCommand(picked, { type: "reveal" });
      return picks.map((_, i) => [score(done, i + 1), toPlayerState(done, i + 1).choices!.result]);
    };
    expect(reveal([80, 77, 60])).toEqual([[5, "exact"], [3, "closest"], [0, null]]);
    expect(reveal([80, 80, 60])).toEqual([[5, "exact"], [5, "exact"], [3, "closest"]]);
    expect(reveal([80, 77, 78])).toEqual([[5, "exact"], [1, "near"], [3, "closest"]]);
    expect(reveal([50, 50, 20])).toEqual([[3, "closest"], [3, "closest"], [0, null]]);
    expect(reveal([78, 77, 60], { ...rules, closest: 0 })).toEqual([[1, "near"], [1, "near"], [0, null]]);
  });

  it("prices a correct and a wrong buzz on their own", () => {
    const points = { ...DEFAULT_POINTS, answers: { ...DEFAULT_POINTS.answers, anime: 4 }, other: { wrongBuzz: 2, step: 1, cooldown: 0 } };
    const buzzed = applyPartyCommand(run(game(), { type: "points", points }, { type: "buzzer", enabled: true }, { type: "play" }), { type: "buzz", playerId: 1 });
    expect(score(applyPartyCommand(buzzed, { type: "score", op: "mark", id: 1, mark: "anime", on: true }), 1)).toBe(4);
    expect(score(applyPartyCommand(buzzed, { type: "play" }), 1)).toBe(-2);
  });
});
