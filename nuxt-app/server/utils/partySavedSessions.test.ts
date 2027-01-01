import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { partySession } from "../db/schema.ts";
import { applyPartyCommand, initialPartyState, toQueueItem, type PartyGameState } from "./partyGame.ts";
import { sessionExists, storeSession, toSavedSession } from "./partySavedSessions.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

type Command = Parameters<typeof applyPartyCommand>[1];
const clip = { kind: "video" as const, source: { type: "remote" as const, url: "https://naedist.animemusicquiz.com/a.webm" } };
const item = (n: number) =>
  toQueueItem({ id: n, songId: n, songTitle: `Song ${n}`, songTitleNative: "", themeSlot: "OP1", artistId: 1, artistName: "Artist", animeId: n,
    animeTitleEnglish: `Show ${n}`, animeTitleRomaji: `Show ${n}`, animeTitleNative: "", animeCoverImageUrl: null, animeYear: 2010, animeStudios: [], animeTags: [] } as never, clip, `t${n}`);
const run = (state: PartyGameState, ...commands: Command[]) => commands.reduce((at, command) => applyPartyCommand(at, command), state);
function game(): PartyGameState {
  const joined = run(initialPartyState(), { type: "score", op: "add", name: "Aki" }, { type: "score", op: "add", name: "Bea" });
  return applyPartyCommand(joined, { type: "load", cardIds: [1] }, { loaded: [item(1), item(2)] });
}
const reveal: Command = { type: "reveal" };

afterEach(() => void db.delete(partySession).run());

describe("toSavedSession", () => {
  it("is null before anything is played", () => {
    expect(toSavedSession(game())).toBeNull();
  });

  it("keeps the songs, how to play them again, and the scores as the board shows them", () => {
    const state = run(game(), reveal, { type: "score", op: "mark", id: 2, mark: "anime", on: true }, { type: "score", op: "set", id: 1, score: 9 });
    const saved = toSavedSession(state)!;
    expect(saved.players).toEqual([{ id: 1, name: "Aki", score: 9 }, { id: 2, name: "Bea", score: 1 }]);
    expect(saved.songs).toHaveLength(1);
    expect(saved.songs[0]!.replay).toMatchObject({ kind: "video", url: clip.source.url, videoId: null });
  });

  it("keeps someone who left with what they earned, and starts over after a reset", () => {
    const left = run(game(), reveal, { type: "score", op: "mark", id: 2, mark: "anime", on: true }, { type: "score", op: "remove", id: 2 }, { type: "score", op: "set", id: 1, score: 3 });
    expect(toSavedSession(left)!.players).toContainEqual({ id: 2, name: "Bea", score: 1 });
    const again = run(left, { type: "score", op: "reset" }, { type: "next" }, reveal);
    expect(toSavedSession(again)!.songs.map((song) => song.answer.songTitle)).toEqual(["Song 2"]);
    expect(toSavedSession(again)!.players.map((player) => player.name)).toEqual(["Aki"]);
  });
});

describe("storeSession", () => {
  it("updates the same save, and makes a new one once it was deleted", () => {
    const data = toSavedSession(run(game(), reveal))!;
    const id = storeSession(null, data);
    expect(storeSession(id, data)).toBe(id);
    expect(db.select().from(partySession).all()).toHaveLength(1);
    db.delete(partySession).run();
    expect(sessionExists(id)).toBe(false);
    expect(sessionExists(storeSession(id, data))).toBe(true);
  });
});
