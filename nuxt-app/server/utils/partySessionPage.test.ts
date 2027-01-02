import { describe, expect, it, vi } from "vitest";
import { applyPartyCommand, initialPartyState, toQueueItem, type PartyGameState } from "./partyGame.ts";

vi.mock("../db/client.ts", () => ({ db: {} }));
const { sessionGames } = await import("./partySavedSessions.ts");
const { playerLines, sessionPage } = await import("./partySessionPage.ts");

type Command = Parameters<typeof applyPartyCommand>[1];
const clip = { kind: "video" as const, source: { type: "remote" as const, url: "https://naedist.animemusicquiz.com/a.webm" } };
const item = (n: number, over: object = {}) =>
  toQueueItem({ id: n, songId: n, songTitle: `Song ${n}`, songTitleNative: "", themeSlot: "OP1", artistName: "Artist", animeTitleEnglish: `Show ${n}`,
    animeTitleRomaji: `Romaji ${n}`, animeTitleNative: "", animeCoverImageUrl: `https://s4.anilist.co/${n}.jpg`, animeStudios: [], animeTags: [], ...over } as never, clip, `t${n}`);
const run = (state: PartyGameState, ...commands: Command[]) => commands.reduce((at, command) => applyPartyCommand(at, command), state);
const join = (name: string): Command => ({ type: "playerJoin", name, claimId: null });
const here = (id: number): Command => ({ type: "playerConnection", id, connected: true });
const mark = (id: number, name: "anime" | "artist" = "anime"): Command => ({ type: "score", op: "mark", id, mark: name, on: true });
const game = (items = [item(1), item(2), item(3)]) => applyPartyCommand(run(initialPartyState(), join("Aki"), join("Bea"), here(1), here(2)), { type: "load", cardIds: [1] }, { loaded: items });
const AT = { at: new Date(2027, 0, 1), covers: true };
const page = (state: PartyGameState, covers = true) => sessionPage(sessionGames(state), { ...AT, covers });

describe("sessionPage", () => {
  it("lists the scores and who got what on each song", () => {
    const html = page(run(game(), { type: "reveal" }, mark(2), mark(2, "artist"), { type: "next" }, { type: "reveal" }));
    expect(html).toContain("Party session, January 1, 2027");
    expect(html).toContain("2 songs");
    expect(html).toContain("+1 Anime</span>");
    expect(html).toContain("+1 Artist</span>");
    expect(html).toContain("Nobody scored");
    expect(html).not.toContain("<h2>Game");
    expect(html.indexOf("Bea")).toBeLessThan(html.indexOf("Aki"));
  });

  it("writes names and answers as text, never as part of the page", () => {
    const state = run({ ...game([item(1, { songTitle: "<script>alert(1)</script>" })]), typingEnabled: true }, join('<img src=x onerror="x">'),
      { type: "typedAnswer", playerId: 1, song: 1, answer: { anime: "<b>Show</b>", slot: "IN", song: "", artist: "" }, ready: true }, { type: "reveal" });
    const html = page(state);
    expect(html).not.toMatch(/<script|<img src=x|<b>Show/);
    expect(html).toContain("&lt;b&gt;Show&lt;/b&gt;, OP/ED: Insert");
  });

  it("keeps each game's own scores after a reset", () => {
    const first = run(game(), { type: "reveal" }, mark(1), { type: "next" });
    const second = run(first, { type: "score", op: "reset" } as Command, { type: "reveal" }, mark(2));
    const games = sessionGames(second);
    expect(games.map(({ players }) => players.map(({ name, score }) => [name, score]))).toEqual([[["Aki", 1], ["Bea", 0]], [["Bea", 1], ["Aki", 0]]]);
    expect(page(second)).toContain("Game 2");
  });

  it("loads covers from https only, and none offline", () => {
    const state = run(game(), { type: "reveal" });
    expect(page(state)).toContain('src="https://s4.anilist.co/1.jpg"');
    expect(page(state, false)).not.toContain("<img");
    expect(page(run(game([item(1, { animeCoverImageUrl: "javascript:x" })]), { type: "reveal" }))).not.toContain("<img");
  });

  it("says so when nothing was played", () => {
    expect(page(initialPartyState())).toContain("Nothing has been played yet");
  });
});

describe("playerLines", () => {
  it("shares a place on equal scores and counts what each got right", () => {
    const [songs] = sessionGames(run(game(), { type: "reveal" }, mark(1), mark(2), { type: "next" }, { type: "reveal" }));
    expect(playerLines(songs!)).toMatchObject([{ name: "Aki", place: 1, scored: 1, marks: { anime: 1, artist: 0 }, wrong: 0 }, { name: "Bea", place: 1 }]);
  });
});
