import { describe, expect, it } from "vitest";
import { applyPartyCommand, initialPartyState, type PartyGameState } from "./partyGame.ts";
import { bestComeback, playerStats, type PlayerScore } from "./partyPlayerStats.ts";
import { currentSession, type PartySessionSong } from "./partySessionLog.ts";
import { toQueueItem } from "./partyGame.ts";

const NAMES: Record<number, string> = { 1: "Aki", 2: "Bea", 3: "Cid", 4: "Dai", 5: "Eri" };
let token = 0;
const song = (points: Record<number, number>, over: Partial<Omit<PartySessionSong, "answer">> & { year?: number; slot?: string } = {}): PartySessionSong => {
  const { year = 2015, slot = "OP1", ...rest } = over;
  token += 1;
  return {
    token: `t${token}`, video: false, revealed: true, present: [1, 2, 3], points, marks: {}, typed: {}, question: null, picks: {}, buzzWinner: null, wrongBuzzes: [],
    answer: { songTitle: `Song ${token}`, themeSlot: slot, facts: { year } }, ...rest,
  } as unknown as PartySessionSong;
};
const board = (songs: PartySessionSong[], ids = [1, 2, 3]): PlayerScore[] =>
  ids.map((id) => ({ id, name: NAMES[id]!, score: songs.reduce((sum, { points }) => sum + (points[id] ?? 0), 0) }));
const stats = (songs: PartySessionSong[], standings = board(songs), showSong = true) =>
  Object.fromEntries(playerStats(songs, standings, (ids) => ids.map((id) => NAMES[id]).join(" & "), showSong).map((stat) => [stat.id, `${stat.winner}: ${stat.detail}`]));
const times = (count: number, make: () => PartySessionSong) => Array.from({ length: count }, make);

describe("playerStats", () => {
  it("has nothing to say about an empty or scoreless game", () => {
    expect(stats([])).toEqual({});
    expect(stats(times(8, () => song({})))).toEqual({});
  });

  it("names the one who climbed the most places, by where they really finished", () => {
    const songs = [song({ 1: 3, 2: 2 }), song({}), song({}), song({ 3: 4 }), song({ 3: 1 })];
    expect(stats(songs).comeback).toBe("Cid: From 3rd to 1st");
    // A score the host typed in is on no song, so the climb would not match the board.
    const typed = board(songs).map((row) => (row.id === 1 ? { ...row, score: 50 } : row));
    expect(bestComeback(songs, typed)).toBeNull();
  });

  it("does not count someone who was not there yet as having been last", () => {
    const songs = [song({ 1: 2, 2: 1 }, { present: [1, 2] }), ...times(3, () => song({}, { present: [1, 2] })), song({ 3: 5 })];
    expect(bestComeback(songs, board(songs))).toBeNull();
  });

  it("counts songs nobody else got, unless they were alone", () => {
    expect(stats([song({ 2: 1 }), song({ 2: 1 }), song({ 2: 1, 1: 1 })]).onlyOne).toBe("Bea: 2 songs nobody else got");
    expect(stats(times(3, () => song({ 2: 1 }, { present: [2] }))).onlyOne).toBeUndefined();
  });

  it("tells old songs from new, and endings from inserts", () => {
    const found = stats([...times(2, () => song({ 1: 1 }, { year: 2004, slot: "ED2" })), ...times(3, () => song({ 3: 1 }, { year: 2024 })), song({ 2: 2 }, { slot: "IN-21049" })]);
    expect(found).toMatchObject({ older: "Aki: 2 songs from before 2010", recent: "Cid: 3 songs from 2020 or later", endings: "Aki: 2 points on endings", inserts: "Bea: 2 points on insert songs" });
  });

  it("counts song names, and songs answered in full", () => {
    const full = { 2: { anime: 1, song: 1, artist: 1 } };
    expect(stats([song({ 2: 3 }, { marks: full }), song({ 2: 1 }, { marks: { 2: { song: 1 } } })])).toMatchObject({ songNames: "Bea: 2 song names right", perfect: "Bea: Anime, song and artist on 1 song" });
  });

  it("judges buzzes, and reads older sessions that only kept the first right one", () => {
    const songs = [song({}, { buzzWinner: 1 }), song({}, { rightBuzzes: [1, 2], wrongBuzzes: [3] }), song({}, { rightBuzzes: [1], wrongBuzzes: [3, 2] })];
    expect(stats(songs)).toMatchObject({ wrongBuzzes: "Cid: 2 wrong buzzes", accuracy: "Aki: 3 of 3 buzzes right" });
  });

  it("finds the quickest right buzz, leaving out wrong ones and videos", () => {
    const songs = [song({}, { rightBuzzes: [1], buzzedAt: { 1: 4.25, 2: 0.4 } }), song({}, { rightBuzzes: [2], buzzedAt: { 2: 3 } }), song({}, { video: true, rightBuzzes: [3], buzzedAt: { 3: 0.1 } })];
    expect(stats(songs).fastest).toBe("Bea: Right after 3.0 seconds");
  });

  it("compares the start with the finish only in a long enough game", () => {
    const songs = [...times(3, () => song({ 1: 1 })), ...times(3, () => song({})), ...times(3, () => song({ 2: 2 }))];
    expect(stats(songs)).toMatchObject({ start: "Aki: 3 points in the first 3 songs", finish: "Bea: 6 points in the last 3 songs" });
    expect(stats(songs.slice(3)).finish).toBeUndefined();
  });

  it("names the biggest song unless titles are kept hidden", () => {
    const big = song({ 1: 6 });
    expect(stats([big, song({ 2: 1 })]).biggest).toBe(`Aki: 6 points on ${big.answer.songTitle}`);
    expect(stats([big], undefined, false).biggest).toBe("Aki: 6 points on one song");
  });

  it("finds the closest two places, and drops a stat too many share", () => {
    expect(stats([song({ 1: 9, 2: 6, 3: 5 })]).close).toBe("Bea & Cid: 1 point apart");
    expect(stats([song({ 1: 9, 2: 9, 3: 2 })]).close).toBeUndefined();
    const tied = times(2, () => song({ 1: 1, 2: 1, 3: 1, 4: 1 }, { year: 2000 }));
    expect(stats(tied, board(tied, [1, 2, 3, 4])).older).toBeUndefined();
  });
});

describe("recording buzzes", () => {
  const clip = { kind: "video" as const, source: { type: "remote" as const, url: "https://naedist.animemusicquiz.com/a.webm" } };
  const item = (n: number) => toQueueItem({ id: n, songId: n, songTitle: `Song ${n}`, songTitleNative: "", themeSlot: "OP1", artistId: 1, artistName: "Artist", animeId: n,
    animeTitleEnglish: `Show ${n}`, animeTitleRomaji: `Show ${n}`, animeTitleNative: "", animeCoverImageUrl: null, animeYear: 2010, animeStudios: [], animeTags: [] } as never, clip, `q${n}`);
  const start = (): PartyGameState => {
    let state = initialPartyState();
    for (const name of ["Aki", "Bea"]) state = applyPartyCommand(state, { type: "playerJoin", name, claimId: null });
    state = applyPartyCommand(state, { type: "load", cardIds: [1] }, { loaded: [item(1), item(2)] });
    return applyPartyCommand({ ...state, buzzerEnabled: true }, { type: "play" });
  };

  it("keeps when each right buzz came, and starts over with the next song", () => {
    let state = applyPartyCommand(start(), { type: "buzz", playerId: 2, heard: 2.5 });
    expect(state.buzz.playerId).toBe(2);
    state = applyPartyCommand(state, { type: "score", op: "mark", id: 2, mark: "anime", on: true });
    state = applyPartyCommand(state, { type: "reveal" });
    expect(currentSession(state).songs[0]).toMatchObject({ rightBuzzes: [2], buzzedAt: { 2: 2.5 } });
    state = applyPartyCommand(applyPartyCommand(state, { type: "next" }), { type: "reveal" });
    expect(currentSession(state).songs[1]).toMatchObject({ rightBuzzes: [], buzzedAt: {} });
  });
});
