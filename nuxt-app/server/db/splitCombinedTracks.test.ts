import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";

const statements = readFileSync("server/db/migrations/0065_split_combined_tracks.sql", "utf8");

function migrated(cardBox: number, tracks: [criterion: string, box: number][]) {
  const db = new Database(":memory:");
  db.exec(`CREATE TABLE card (id INTEGER PRIMARY KEY, box INTEGER, streak INTEGER, next_review_at INTEGER);
    CREATE TABLE card_track (id INTEGER PRIMARY KEY, card_id INTEGER, criterion TEXT, box INTEGER, streak INTEGER, next_review_at INTEGER, UNIQUE (card_id, criterion));`);
  db.prepare("INSERT INTO card VALUES (1, ?, 0, 5)").run(cardBox);
  for (const [criterion, box] of tracks) db.prepare("INSERT INTO card_track (card_id, criterion, box, streak, next_review_at) VALUES (1, ?, ?, 0, ?)").run(criterion, box, box * 100);
  for (const statement of statements.split("--> statement-breakpoint")) db.exec(statement);
  return {
    title: db.prepare("SELECT box, next_review_at AS due FROM card").get(),
    tracks: db.prepare("SELECT criterion, box, next_review_at AS due FROM card_track ORDER BY criterion").all(),
  };
}

describe("migration 0065", () => {
  it("gives a combination's progress to each of its parts, and drops the combination", () => {
    expect(migrated(1, [["title+slot+artist", 3]])).toEqual({
      title: { box: 3, due: 300 },
      tracks: [{ criterion: "artist", box: 3, due: 300 }, { criterion: "slot", box: 3, due: 300 }],
    });
  });

  it("keeps whichever progress is further along", () => {
    expect(migrated(5, [["title+song", 2], ["song+artist", 4], ["song", 3], ["artist", 5]])).toEqual({
      title: { box: 5, due: 5 },
      tracks: [{ criterion: "artist", box: 5, due: 500 }, { criterion: "song", box: 4, due: 400 }],
    });
  });

  it("leaves a library without combinations alone", () => {
    expect(migrated(2, [["song", 3]])).toEqual({ title: { box: 2, due: 5 }, tracks: [{ criterion: "song", box: 3, due: 300 }] });
  });
});
