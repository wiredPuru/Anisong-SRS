import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { partySession, partyStatChange, partyStatName } from "../db/schema.ts";
import type { SavedSessionData } from "./partySavedSessions.ts";
import { partyAllTime, partyStats, renameStatPlayer, setPlayerStat, setSongPlays, splitStatName } from "./partyStats.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

const song = (title: string, present: number[], token = title, video = false) =>
  ({ token, video, present, answer: { animeTitleEnglish: "Show", animeTitleRomaji: "Show", songTitle: title, artistName: "Artist" } });
function save(scores: Record<string, number>, songs: ReturnType<typeof song>[], day = 1) {
  const players = Object.entries(scores).map(([name, score], i) => ({ id: i + 1, name, score }));
  db.insert(partySession).values({ playedAt: new Date(Date.UTC(2026, 0, day)), data: { songs, players } as unknown as SavedSessionData }).run();
}
const row = (name: string) => partyStats().players.find((player) => player.name === name);

afterEach(() => {
  for (const table of [partySession, partyStatChange, partyStatName]) db.delete(table).run();
});

describe("counting", () => {
  it("adds up sessions, points and songs by name, however it was typed", () => {
    save({ Mika: 5, Ren: 2 }, [song("A", [1, 2]), song("B", [1])]);
    save({ " mika ": 4 }, [song("A", [1])], 2);
    expect(row("Mika")).toMatchObject({ sessions: 2, points: 9, average: 4.5, songs: 3 });
    expect(row("Ren")).toMatchObject({ sessions: 1, points: 2, songs: 1 });
  });

  it("counts each song once a game, and leaves videos out of the songs", () => {
    save({ Mika: 1 }, [song("A", [1]), song("Video", [1], "v", true), song("Video", [1], "v#2", true)]);
    save({ Mika: 1 }, [song("a", [1])], 3);
    expect(partyStats().songs).toMatchObject([{ song: "A", plays: 2, lastPlayed: new Date(Date.UTC(2026, 0, 3)) }]);
    expect(row("Mika")!.songs).toBe(3);
  });
});

describe("typing over a number", () => {
  it("keeps adding new games on top, and goes back to the count when cleared", () => {
    save({ Mika: 5 }, [song("A", [1])]);
    setPlayerStat("mika", "sessions", 10);
    setPlayerStat("mika", "average", 7.5);
    expect(row("Mika")).toMatchObject({ sessions: 10, points: 75, average: 7.5, counted: { sessions: 1, points: 5 } });
    save({ Mika: 3 }, [song("A", [1])], 2);
    expect(row("Mika")).toMatchObject({ sessions: 11, points: 78 });
    setPlayerStat("mika", "sessions", null);
    setPlayerStat("mika", "average", null);
    expect(row("Mika")).toMatchObject({ sessions: 2, points: 8 });
    expect(db.select().from(partyStatChange).all()).toEqual([]);
  });

  it("does the same for songs, which outlive their sessions once typed over", () => {
    save({ Mika: 5 }, [song("A", [1])]);
    expect(setSongPlays("show|a", 4)).toBe("ok");
    db.delete(partySession).run();
    expect(partyStats().songs).toMatchObject([{ anime: "Show", song: "A", artist: "Artist", plays: 3, lastPlayed: null }]);
    expect(setSongPlays("show|nope", 4)).toBe("missing");
  });

  it("needs sessions before an average", () => {
    save({ Mika: 5 }, [song("A", [1])]);
    setPlayerStat("mika", "sessions", 0);
    expect(setPlayerStat("mika", "average", 3)).toBe("noSessions");
  });
});

describe("names", () => {
  it("combines two players, in later games too, and takes them apart again with what was typed", () => {
    save({ Mika: 5, Mikachan: 2 }, [song("A", [1, 2])]);
    save({ Mikachan: 3 }, [song("A", [1])], 2);
    setPlayerStat("mikachan", "points", 15);
    renameStatPlayer("mikachan", "mika");
    save({ MikaChan: 1 }, [song("A", [1])], 3);
    expect(partyStats().players).toMatchObject([{ name: "Mika", sessions: 3, points: 21, songs: 3, also: [{ name: "Mikachan" }] }]);
    splitStatName("mikachan");
    expect(row("Mika")).toMatchObject({ sessions: 1, points: 5, also: [] });
    expect(partyStats().players.find((player) => player.key === "mikachan")).toMatchObject({ sessions: 3, points: 16 });
  });

  it("renames, renames again and renames back", () => {
    save({ Mika: 5 }, [song("A", [1])]);
    renameStatPlayer("mika", "Mikasa");
    setPlayerStat("mikasa", "points", 6);
    renameStatPlayer("mikasa", "Mi");
    expect(partyStats().players).toMatchObject([{ key: "mi", name: "Mi", points: 6, also: [{ name: "Mika" }] }]);
    renameStatPlayer("mi", "MIKA");
    expect(partyStats().players).toMatchObject([{ key: "mika", name: "MIKA", points: 6, also: [] }]);
    expect(renameStatPlayer("gone", "x")).toBe("missing");
  });

  it("combines with a player by one of their other names", () => {
    save({ Mika: 5, Ren: 1 }, [song("A", [1, 2])]);
    renameStatPlayer("mika", "Mikasa");
    renameStatPlayer("ren", "Mika");
    expect(partyStats().players).toMatchObject([{ name: "Mikasa", points: 6, sessions: 1, songs: 1 }]);
  });
});

describe("partyAllTime", () => {
  it("has nothing to add on the first game", () => {
    save({ Mika: 5 }, [song("A", [1])]);
    expect(partyAllTime([{ id: 1, name: "Mika" }])).toBeNull();
  });

  it("gives returning players their totals, also under a combined name", () => {
    save({ Mika: 5, Ren: 9 }, [song("A", [1, 2])]);
    save({ Mikachan: 3, Yui: 1 }, [song("A", [1, 2])], 2);
    renameStatPlayer("mikachan", "Mika");
    const found = partyAllTime([{ id: 7, name: "mikachan" }, { id: 8, name: "Yui" }])!;
    expect(found.scores).toEqual({ 7: { sessions: 2, points: 8 } });
    expect(found.stats.map((stat) => [stat.id, stat.winner, stat.detail])).toEqual([
      ["allLeader", "Ren", "9 points over every game"],
      ["allRegular", "Mika", "2 games"],
      ["allSong", "A", "Show, 2 times"],
    ]);
  });
});
