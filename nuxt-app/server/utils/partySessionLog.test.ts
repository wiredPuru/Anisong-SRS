import { describe, expect, it } from "vitest";
import { applyPartyCommand, buildSummary, initialPartyState, phoneSongDetail, playedPartyItem, toHostState, toQueueItem, type PartyGameState } from "./partyGame.ts";
import { funStats, longestDroughts, longestStreaks } from "./partyFunStats.ts";
import { currentSession, sessionCsv, songScorers } from "./partySessionLog.ts";

type Command = Parameters<typeof applyPartyCommand>[1];
const clip = { kind: "video" as const, source: { type: "remote" as const, url: "https://naedist.animemusicquiz.com/a.webm" } };
const item = (n: number, over: { artistName?: string; themeSlot?: string } = {}) =>
  toQueueItem({ id: n, songId: n, localVideoPath: null, localAudioPath: null, animethemesVideoUrl: null, animethemesAudioUrl: null,
    box: 1, streak: 0, nextReviewAt: new Date(), createdAt: new Date(), songTitle: `Song ${n}`, songTitleNative: "", themeSlot: "OP1",
    artistId: 1, artistName: "Artist", animeId: n, animeTitleEnglish: `Show ${n}`, animeTitleRomaji: `Show ${n}`, animeTitleNative: "",
    animeCoverImageUrl: null, animeYear: 2010 + n, animeStudios: [], animeTags: [], ...over } as never, clip, `t${n}`);

const run = (state: PartyGameState, ...commands: Command[]) => commands.reduce((at, command) => applyPartyCommand(at, command), state);
const mark = (id: number, name: "anime" | "slot" | "song" | "artist" = "anime", on = true): Command => ({ type: "score", op: "mark", id, mark: name, on });
const reveal: Command = { type: "reveal" };
const next: Command = { type: "next" };

function game(count = 4): PartyGameState {
  const joined = run(initialPartyState(), ...["Aki", "Bea", "Cid"].map((name): Command => ({ type: "playerJoin", name, claimId: null })));
  return applyPartyCommand(joined, { type: "load", cardIds: [1] }, { loaded: Array.from({ length: count }, (_, i) => item(i + 1)) });
}
const lines = (state: PartyGameState) => sessionCsv(currentSession(state)).trim().split("\r\n");
const row = (state: PartyGameState, line: number) => {
  const [header, ...rows] = lines(state).map((text) => text.split(","));
  return Object.fromEntries(header!.map((name, i) => [name, rows[line - 1]![i]]));
};

describe("session log", () => {
  it("logs a revealed song with who scored, how much and for what", () => {
    const state = run(game(), reveal, mark(2), mark(2, "artist"), { type: "score", op: "adjust", id: 1, delta: 5 });
    expect(row(state, 1)).toMatchObject({ Anime: "Show 1", "OP/ED": "OP1", Player: "Aki", Points: "5", "Anime points": "", "Other points": "5" });
    expect(row(state, 2)).toMatchObject({ Player: "Bea", Points: "2", "Anime points": "1", "Artist points": "1", "Song points": "", "Other points": "" });
  });

  it("follows corrections, also after coming back to a song", () => {
    const first = run(game(), reveal, mark(1), next, { type: "previous" }, reveal);
    expect(row(first, 1)).toMatchObject({ Player: "Aki", Points: "1" });
    expect(row(run(first, mark(1, "anime", false)), 1)).toMatchObject({ Player: "Aki", Points: "0", "Anime points": "" });
    expect(currentSession(first).songs).toHaveLength(1);
  });

  it("keeps what was typed, and shows an insert's name rather than its id", () => {
    const typed = run({ ...game(), typingEnabled: true }, { type: "typedAnswer", playerId: 3, song: 1, answer: { anime: "=Show 1", slot: "IN", song: "", artist: "" }, ready: true }, reveal);
    expect(row(typed, 1)).toMatchObject({ Player: "Cid", "Typed anime": "'=Show 1", "Typed OP/ED": "Insert", Points: "1", "Anime points": "1" });
    const insert = applyPartyCommand(game(), { type: "load", cardIds: [1] }, { loaded: [item(9, { themeSlot: "IN-21049" })] });
    expect(lines(run(insert, reveal)).join()).not.toContain("21049");
  });

  it("records buzzes, right and wrong", () => {
    const state = run(game(), { type: "buzzer", enabled: true }, { type: "play" }, { type: "playerConnection", id: 1, connected: true }, { type: "buzz", playerId: 1 }, { type: "play" }, { type: "buzz", playerId: 2 }, mark(2));
    const rows = [row(state, 1), row(state, 2)];
    expect(rows.find((r) => r.Player === "Bea")).toMatchObject({ Buzz: "Right", "Anime points": "1" });
    expect(rows.find((r) => r.Player === "Aki")).toMatchObject({ Buzz: "Wrong", Points: "0" });
  });

  it("tells the phones a wrong buzz from other points, and adds up a video's questions", () => {
    const song = { game: 1, cardId: 1, answer: {} as never, video: true, revealed: true, present: [], typed: {}, question: null, picks: {}, buzzWinner: null, wrongBuzzes: [] };
    const base = game();
    const songs = [
      { ...song, token: "t1", points: { 1: 2, 2: -1 }, marks: { 1: { anime: 2 } }, wrongBuzzes: [2] },
      { ...song, token: "t1#2", points: { 1: 3 }, marks: { 1: { anime: 2 } } },
      { ...song, game: 0, token: "t2", points: { 1: 9 }, marks: {} },
    ];
    const scorers = songScorers(currentSession({ ...base, session: { ...base.session, songs } }));
    expect(scorers.get("t2")).toBeUndefined();
    expect(scorers.get("t1")).toEqual([
      { id: 1, name: "Aki", points: 5, parts: [{ mark: "anime", points: 4 }, { mark: "other", points: 1 }] },
      { id: 2, name: "Bea", points: -1, parts: [{ mark: "wrongBuzz", points: -1 }] },
    ]);
  });

  it("leaves out a song passed over before it played, and lists one nobody got", () => {
    const passed = run(game(), next);
    expect(currentSession(passed).songs).toEqual([]);
    const played = run({ ...game(), position: { token: "t1", elapsed: 12 } as never }, next);
    expect(row(played, 1)).toMatchObject({ Anime: "Show 1", Player: "Nobody", Points: "" });
  });

  it("outlives End game, a rename and someone leaving, and a score reset starts a new game", () => {
    const state = run(game(), reveal, mark(1), mark(2), { type: "score", op: "rename", id: 1, name: "Akira" }, next, { type: "score", op: "remove", id: 2 }, { type: "clear" });
    expect(state.index).toBe(-1);
    expect(toHostState(state).sessionSongs).toBe(1);
    expect([row(state, 1).Player, row(state, 2).Player]).toEqual(["Akira", "Bea"]);
    const again = run(applyPartyCommand(run(state, { type: "score", op: "reset" }), { type: "load", cardIds: [1] }, { loaded: [item(7)] }), reveal, mark(1));
    expect(row(again, 3)).toMatchObject({ Game: "2", "#": "1", Anime: "Show 7", Points: "1" });
    expect(buildSummary(again).played).toBe(1);
  });

  it("follows a song whose clip was swapped", () => {
    const state = applyPartyCommand(run(game(), reveal, mark(1)), { type: "changeSource" }, { loaded: [{ ...item(1), token: "fresh" }] });
    const session = currentSession(run(state, mark(1, "song")));
    expect(session.songs).toMatchObject([{ token: "fresh", points: { 1: 2 } }]);
  });
});

describe("fun stats", () => {
  const all = { anime: true, artist: true, song: true };
  const statsOf = (state: PartyGameState, shown = all) => Object.fromEntries(funStats(currentSession(state), shown).map((stat) => [stat.id, stat]));

  it("finds the longest run of scoring songs, broken by a miss", () => {
    const state = run(game(4), reveal, mark(1), next, reveal, mark(1), mark(2), next, reveal, mark(2), next, reveal, mark(2));
    expect(longestStreaks(currentSession(state).songs)).toEqual(new Map([[1, 2], [2, 3]]));
    expect(statsOf(state).streak).toMatchObject({ winner: "Bea", detail: "Scored 3 songs in a row" });
  });

  it("names ties together, and the artist heard most", () => {
    const state = run(game(2), reveal, mark(1), mark(2), next, reveal, mark(1), mark(2));
    expect(statsOf(state).streak!.winner).toBe("Aki & Bea");
    expect(statsOf(state).artist).toMatchObject({ winner: "Artist", detail: "2 songs" });
    const unknown = applyPartyCommand(game(1), { type: "load", cardIds: [1] }, { loaded: [1, 2].map((n) => item(n, { artistName: "Unknown Artist" })) });
    expect(statsOf(run(unknown, reveal, next, reveal)).artist).toBeUndefined();
  });

  it("counts only revealed songs, and nothing the host keeps hidden", () => {
    expect(funStats(currentSession(run(game(1), mark(1))), all)).toEqual([]);
    const twice = applyPartyCommand(game(1), { type: "load", cardIds: [1] }, { loaded: [item(1), { ...item(1), token: "again" }] });
    const state = run(twice, { type: "playerConnection", id: 2, connected: true }, reveal, mark(1), next, reveal, mark(1));
    expect(funStats(currentSession(state), all).map((stat) => stat.title)).toEqual(["Longest streak", "Most played artist", "Most played anime", "Longest drought"]);
    expect(statsOf(state).anime).toMatchObject({ winner: "Show 1", detail: "2 songs" });
    expect(Object.keys(statsOf(state, { anime: false, artist: false, song: false }))).toEqual(["streak", "drought"]);
  });

  it("names whoever got the most artists, and no anime played only once", () => {
    const state = run(game(2), reveal, mark(2, "artist"), next, reveal);
    expect(statsOf(state).voice).toMatchObject({ winner: "Bea", detail: "1 artist right" });
    expect(statsOf(state).anime).toBeUndefined();
  });

  it("finds the longest run without points, through a locked phone but not after someone leaves", () => {
    const phone = (id: number, connected: boolean): Command => ({ type: "playerConnection", id, connected });
    const online = run(game(6), phone(1, true), phone(2, true), phone(3, true));
    const state = run(online, reveal, mark(1), next, phone(2, false), reveal, mark(1), next, phone(3, false), reveal, mark(1), next, phone(2, true), reveal, next, reveal, mark(1), next, reveal, mark(2));
    expect(longestDroughts(currentSession(state).songs)).toEqual(new Map([[1, 1], [2, 5], [3, 2]]));
    expect(statsOf(state).drought).toMatchObject({ winner: "Bea", detail: "5 songs in a row without a point" });
    expect(statsOf(run(online, reveal, next, reveal)).drought).toBeUndefined();
  });

  it("leaves a corrected score out of the song it was corrected on", () => {
    const before = run(game(1), reveal, mark(1));
    const state = run(before, { type: "score", op: "set", id: 2, score: 9 });
    expect(state.scoreboard.players.map((p) => p.score)).toEqual([before.scoreboard.players[0]!.score, 9, 0]);
    expect(state.roundPoints).toEqual(before.roundPoints);
    expect(state.session).toEqual(before.session);
    expect(run(state, { type: "score", op: "set", id: 2, score: 9 })).toBe(state);
  });
});

describe("looking back at a played song", () => {
  it("opens only songs already played", () => {
    const state = run(game(3), reveal, next);
    expect(playedPartyItem(state, 1)?.token).toBe("t1");
    for (const number of [0, 2, 3, 99, Number.NaN, 1.5]) expect(playedPartyItem(state, number)).toBeNull();
    expect(playedPartyItem(run(state, reveal), 2)?.token).toBe("t2");
  });

  it("keeps the host's hidden parts hidden", () => {
    const shows = [{ aniListId: 1, title: "Show 1", year: 2011, current: true, themes: [{ slot: "OP1", song: "Song 1", artist: "Artist", versions: [], match: "playing" as const, slotMatters: false }] }];
    const fields = { anime: true, song: true, slot: true, artist: true };
    expect(phoneSongDetail(item(1), shows, fields)).toMatchObject({ answer: { anime: "Show 1", artist: "Artist" }, history: shows });
    expect(phoneSongDetail(item(1), shows, { ...fields, artist: false }).history![0]!.themes[0]!.artist).toBe("");
    expect(phoneSongDetail(item(1), shows, { ...fields, anime: false })).toMatchObject({ answer: { anime: "" }, history: null });
  });
});
