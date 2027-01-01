import { describe, expect, it } from "vitest";
import { applyPartyCommand, initialPartyState, parsePartyCommand, toDisplayState, toHostState, toPlayerState, toQueueItem, type PartyGameState } from "./partyGame.ts";
import { DEFAULT_POINTS, parsePartyPoints, upgradeSavedPoints } from "./partyPoints.ts";

type Command = Parameters<typeof applyPartyCommand>[1];
const clip = { kind: "video" as const, source: { type: "remote" as const, url: "https://naedist.animemusicquiz.com/a.webm" } };
const card = { id: 1, songId: 1, localVideoPath: null, localAudioPath: null, animethemesVideoUrl: null, animethemesAudioUrl: null,
  box: 1, streak: 0, nextReviewAt: new Date(), createdAt: new Date(), songTitle: "Blue Bird", songTitleNative: "Blue Bird", themeSlot: "OP3",
  artistId: 1, artistName: "Ikimono-gakari", animeId: 1, animeTitleEnglish: "Naruto", animeTitleRomaji: "Naruto", animeTitleNative: "Naruto",
  animeCoverImageUrl: null, animeYear: null, animeStudios: [], animeTags: [] } as never;
const points = { ...DEFAULT_POINTS, answers: { anime: 3, slot: 1, song: 2, artist: 4 }, choices: { ...DEFAULT_POINTS.choices, artist: 5 } };

const run = (state: PartyGameState, ...commands: Command[]) => commands.reduce((current, command) => applyPartyCommand(current, command), state);
const game = (...commands: Command[]) =>
  run(
    applyPartyCommand(
      run(initialPartyState(), { type: "score", op: "add", name: "Aki" }, { type: "score", op: "add", name: "Bea" }, { type: "points", points }),
      { type: "load", cardIds: [1] },
      { loaded: [toQueueItem(card, clip, "t1"), toQueueItem(card, clip, "t2")] },
    ),
    ...commands,
  );
const score = (state: PartyGameState, id: number) => state.scoreboard.players.find((p) => p.id === id)!.score;
const mark = (id: number, name: string, on = true) => ({ type: "score", op: "mark", id, mark: name, on }) as Command;
const typed = (playerId: number, answer: Partial<Record<"anime" | "slot" | "song" | "artist", string>>, song = 1, ready = false): Command => ({ type: "typedAnswer", playerId, song, ready, answer: { anime: "", slot: "", song: "", artist: "", ...answer } });

describe("marks", () => {
  it("gives each category its own points once, and takes exactly those back", () => {
    const marked = game(mark(1, "anime"), mark(1, "slot"));
    expect(score(marked, 1)).toBe(4);
    expect(applyPartyCommand(marked, mark(1, "anime"))).toBe(marked);
    const repriced = run(marked, { type: "points", points: DEFAULT_POINTS }, mark(1, "anime", false));
    expect(score(repriced, 1)).toBe(1);
    expect(toHostState(repriced).marks).toEqual({ 1: { slot: 1 } });
  });

  it("multiplies by the stake and remembers the multiplied points after it is cleared", () => {
    const staked = game({ type: "stake", config: { multiplier: 2, risk: false, playerId: 1 } }, mark(1, "song"), { type: "stake", config: null });
    expect(score(staked, 1)).toBe(4);
    expect(score(run(staked, mark(1, "song", false)), 1)).toBe(0);
  });

  it("keeps marks with their song when the game moves on and back, and drops them on a score reset", () => {
    const marked = game(mark(1, "anime"));
    const next = run(marked, { type: "next" });
    expect(toHostState(next).marks).toEqual({});
    expect(toHostState(run(next, { type: "previous" })).marks).toEqual({ 1: { anime: 3 } });
    expect(toHostState(run(marked, { type: "score", op: "reset" })).marks).toEqual({});
  });

  it("follows the song when its clip is swapped", () => {
    const swapped = applyPartyCommand(game(mark(1, "anime")), { type: "changeSource" }, { loaded: [toQueueItem(card, clip, "t9")] });
    expect(score(run(swapped, mark(1, "anime", false)), 1)).toBe(0);
  });

  it("takes marks as a right buzz, and charges the anime for a risky miss played past", () => {
    const buzzing = (risk: boolean) => game({ type: "buzzer", enabled: true }, { type: "stake", config: { multiplier: 2, risk, playerId: null } }, { type: "buzz", playerId: 1 });
    const right = run(buzzing(false), mark(1, "anime"));
    expect(right).toMatchObject({ phase: "guessing", buzz: { winnerId: 1 } });
    expect(score(right, 1)).toBe(6);
    expect(run(right, mark(1, "slot"), mark(1, "anime", false)).buzz.winnerId).toBeNull();
    expect(score(run(buzzing(true), { type: "play" }), 1)).toBe(-6);
  });

  it("scores multiple choice by what it asked", () => {
    const choices = { category: "artist" as const, question: "Who?", options: ["A", "B"], correct: 1, guess: null, source: null };
    const asked = applyPartyCommand(game({ type: "typing", enabled: true }, typed(1, { anime: "Naruto" })), { type: "choices", enabled: true, category: "artist" }, { choices });
    const revealed = run(asked, { type: "choicePick", playerId: 1, pick: 1 }, { type: "reveal" });
    expect(score(revealed, 1)).toBe(5);
    expect(toHostState(revealed).marks).toEqual({ 1: { choice: 5 } });
    expect(toPlayerState(asked, 1).typing).toBeNull();
  });
});

describe("AMQ mode", () => {
  it("takes the buzzer's place, and gives it back", () => {
    const typing = game({ type: "buzzer", enabled: true }, { type: "typing", enabled: true });
    expect(typing).toMatchObject({ typingEnabled: true, buzzerEnabled: false });
    expect(run(typing, { type: "buzz", playerId: 1 }).buzz.playerId).toBeNull();
    expect(run(typing, { type: "buzzer", enabled: true })).toMatchObject({ typingEnabled: false, buzzerEnabled: true });
    expect(run(typing, { type: "clear" })).toMatchObject({ typingEnabled: true, points });
  });

  it("awards the OP/ED bonus only alongside a correct anime guess", () => {
    const open = game({ type: "typing", enabled: true });
    for (const anime of ["Bleach", ""]) {
      const revealed = run(open, typed(1, { anime, slot: "OP3", song: "Blue Bird" }), typed(2, { anime: "naruto", slot: "OP3" }), { type: "reveal" });
      expect(toHostState(revealed).marks).toEqual({ 1: { song: 2 }, 2: { anime: 3, slot: 1 } });
    }
  });

  it("keeps the last answer and marks every right box at the reveal", () => {
    const open = game({ type: "typing", enabled: true }, typed(1, { anime: "Bleach" }), typed(1, { anime: "naruto", song: "bluebird", artist: "Aimer" }), typed(2, { artist: "ikimono gakari" }));
    expect(score(open, 1)).toBe(0);
    const revealed = run(open, { type: "reveal" });
    expect([score(revealed, 1), score(revealed, 2)]).toEqual([5, 4]);
    expect(toPlayerState(revealed, 1).typing).toMatchObject({ saved: { artist: "Aimer" }, results: { anime: 3, song: 2 } });
  });

  it("tells a phone what it earned until the next song, and who got what in its song log", () => {
    const revealed = game(mark(1, "anime"), mark(1, "song"), { type: "score", op: "adjust", id: 2, delta: 1 } as Command, { type: "reveal" });
    expect(toPlayerState(revealed, 1).earned).toEqual({ points: 5, marks: ["anime", "song"] });
    const next = run(revealed, { type: "next" });
    expect(toPlayerState(next, 1).earned).toBeNull();
    expect(toPlayerState(next, 2).log[0]!.scorers).toEqual([
      { id: 1, name: "Aki", points: 5, parts: [{ mark: "anime", points: 3 }, { mark: "song", points: 2 }] },
      { id: 2, name: "Bea", points: 1, parts: [{ mark: "other", points: 1 }] },
    ]);
  });

  it("drops a corrected mark from the song log, and a reset game's points", () => {
    const fixed = game(mark(1, "anime"), mark(1, "anime", false), mark(2, "anime"), { type: "reveal" });
    expect(toPlayerState(fixed, 1).log[0]!.scorers.map((s) => s.name)).toEqual(["Bea"]);
    expect(toPlayerState(run(fixed, { type: "score", op: "reset" }), 1).log[0]!.scorers).toEqual([]);
  });

  it("does not pay twice for a mark the host already gave", () => {
    expect(score(game({ type: "typing", enabled: true }, typed(1, { anime: "Naruto" }), mark(1, "anime"), { type: "reveal" }), 1)).toBe(3);
  });

  it("refuses answers for another song, after the reveal, or while it is off", () => {
    const open = game({ type: "typing", enabled: true });
    expect(run(open, typed(1, { anime: "Naruto" }, 2))).toBe(open);
    const revealed = run(open, { type: "reveal" });
    expect(run(revealed, typed(1, { anime: "Naruto" }))).toBe(revealed);
    const off = game();
    expect(run(off, typed(1, { anime: "Naruto" }))).toBe(off);
    expect(run(open, typed(1, { anime: "Naruto" }), { type: "next" }).typed).toEqual({});
  });

  it("shows a phone only its own answer, and nothing about what is right before the reveal", () => {
    const view = toPlayerState(game({ type: "typing", enabled: true }, typed(2, { anime: "Secret guess" })), 1);
    expect(view.typing).toEqual({ fields: [{ id: "anime", points: 3 }, { id: "slot", points: 1 }, { id: "song", points: 2 }, { id: "artist", points: 4 }], slotTypes: ["OP", "ED"], saved: null, ready: false, results: null });
    expect(JSON.stringify(view)).not.toMatch(/Secret guess|Naruto|Blue Bird/);
  });

  it("marks who submitted until they change something or the song moves on", () => {
    const open = game({ type: "typing", enabled: true }, typed(1, { anime: "Naruto" }, 1, true), typed(2, {}, 1, true));
    expect(open.typedReady).toEqual([1, 2]);
    expect(toPlayerState(open, 1).typing?.ready).toBe(true);
    expect(run(open, typed(1, { anime: "Bleach" })).typedReady).toEqual([2]);
    expect(run(open, { type: "next" }).typedReady).toEqual([]);
  });

  it("grades what is typed whether or not it was submitted", () => {
    const open = game({ type: "typing", enabled: true }, typed(1, { anime: "Naruto" }), typed(2, { anime: "Naruto" }, 1, true), { type: "reveal" });
    expect([score(open, 1), score(open, 2)]).toEqual([3, 3]);
  });

  it("offers only the kinds of song this game can play", () => {
    const open = game({ type: "typing", enabled: true });
    const types = (state: PartyGameState) => toPlayerState(state, 1).typing?.slotTypes;
    const queueOf = (...slots: string[]) => ({ ...open, queue: slots.map((themeSlot, n) => ({ ...open.queue[0]!, token: `q${n}`, answer: { ...open.queue[0]!.answer, themeSlot } })) });
    expect(types(queueOf("OP1", "IN-5"))).toEqual(["OP", "ED", "IN"]);
    expect(types(queueOf("OP1", "OP2", "OP1", "OP3", "OP1"))).toEqual(["OP"]);
    const endless = (themeTypes: ("OP" | "ED" | "IN")[]) => ({ difficulties: null, downloadedOnly: false, popularity: "any" as const, outsideLibrary: false, scope: { type: "all" as const }, filtered: true, themeTypes });
    expect(types({ ...queueOf("ED1"), endless: endless(["ED"]) })).toEqual(["ED"]);
    expect(types({ ...queueOf("OP1"), endless: endless(["ED"]) })).toEqual(["OP", "ED"]);
    const inserts = { ...queueOf("IN-5"), endless: endless(["IN"]) };
    expect(toPlayerState(inserts, 1).typing?.fields.map(({ id }) => id)).not.toContain("slot");
  });

  it("tells the display what each player was marked for", () => {
    const marked = game(mark(1, "song"), mark(1, "anime"), mark(2, "slot"), mark(2, "slot", false));
    expect(toDisplayState(marked).roundPoints).toEqual([{ id: 1, name: "Aki", points: 5, marks: ["anime", "song"] }, { id: 2, name: "Bea", points: 0, marks: [] }]);
    expect(toDisplayState(run(marked, { type: "next" })).roundPoints).toEqual([]);
  });

  it("can keep the scoreboard and rules off the display until the reveal", () => {
    const open = game({ type: "score", op: "show", visible: true }, { type: "rules", text: "Be nice" }, { type: "scoresOnReveal", enabled: true });
    expect(toDisplayState(open)).toMatchObject({ scoreboard: null, rules: null });
    const revealed = run(open, { type: "reveal" });
    expect(toDisplayState(revealed)).toMatchObject({ scoreboard: [{ name: "Aki" }, { name: "Bea" }], rules: "Be nice" });
    expect(toDisplayState(run(revealed, { type: "next" })).scoreboard).toBeNull();
    expect(toDisplayState(run(open, { type: "clear" })).scoreboard).not.toBeNull();
    expect(toDisplayState(run(revealed, { type: "score", op: "show", visible: false })).scoreboard).toBeNull();
  });

  it("leaves out a box worth nothing", () => {
    const free = { ...points, answers: { ...points.answers, artist: 0 } };
    expect(toPlayerState(game({ type: "typing", enabled: true }, { type: "points", points: free }), 1).typing?.fields.map(({ id }) => id)).toEqual(["anime", "slot", "song"]);
  });
});

describe("parsing", () => {
  it("takes whole points from 0 to 100 for every category", () => {
    expect(parsePartyPoints(points)).toEqual(points);
    for (const anime of [-1, 101, 1.5, "2", undefined]) expect(parsePartyPoints({ ...points, answers: { ...points.answers, anime } })).toHaveProperty("error");
    expect(parsePartyPoints(null)).toHaveProperty("error");
    expect(parsePartyPoints({ ...points, other: { ...points.other, step: 0 } })).toHaveProperty("error");
    const old = { answers: points.answers, choices: { ...points.choices, year: 1, score: 1 } };
    expect(parsePartyPoints(upgradeSavedPoints(old))).toEqual(points);
  });

  it("refuses an unknown mark", () => {
    expect(parsePartyCommand({ type: "score", op: "mark", id: 1, mark: "slot", on: true })).toEqual(mark(1, "slot"));
    expect(parsePartyCommand({ type: "score", op: "mark", id: 1, mark: "studio", on: true })).toHaveProperty("error");
  });
});
