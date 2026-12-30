import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { anime, card, reviewLog, song } from "../db/schema.ts";
import { getNextDueCard } from "./cards.ts";
import { studyDateExpr, studyDayNumber, studyDayStart } from "./dayStart.ts";
import { getOrCreateArtist, upsertAnime, upsertSong } from "./lookup.ts";
import { getDayStartHour, setDayStartHour } from "./mediaLibrary.ts";
import { addMyDeck } from "./myDecks.ts";
import { getReviewForecast, getReviewTimeline, toLocalDateKey } from "./stats.ts";
import { recordReview } from "./study.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite);
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

beforeEach(() => {
  vi.useRealTimers();
  db.delete(card).run();
  db.delete(song).run();
  db.delete(anime).run();
  setDayStartHour(4);
});

const at = (day: number, hour: number, minute = 0) => new Date(2026, 8, day, hour, minute);

function addStudiedCard(nextReviewAt: Date): number {
  const animeId = upsertAnime({ aniListId: 1, titleEnglish: "K-On!", titleRomaji: "K-On!", titleNative: "けいおん！" } as Parameters<typeof upsertAnime>[0]).id;
  const artistId = getOrCreateArtist("Yui").id;
  const songId = upsertSong({ animeId, artistId, title: "Cagayake", themeSlot: "OP1" }).id;
  addMyDeck({ type: "artist", id: artistId });
  return db.insert(card).values({ songId, animethemesAudioUrl: "https://a/x.ogg", box: 2, nextReviewAt }).returning().get().id;
}

describe("studyDayStart", () => {
  it("keeps the small hours in the day before", () => {
    expect(studyDayStart(at(10, 3, 59), 0, 4)).toEqual(at(9, 4));
    expect(studyDayStart(at(10, 4), 0, 4)).toEqual(at(10, 4));
    expect(studyDayStart(at(10, 23), 1, 4)).toEqual(at(11, 4));
    expect(studyDayStart(at(1, 2), 0, 4)).toEqual(new Date(2026, 7, 31, 4));
    expect(studyDayStart(at(10, 0), 0, 0)).toEqual(at(10, 0));
  });

  it("starts at the same clock time through both clock changes", () => {
    for (const [month, day] of [[2, 7], [2, 8], [9, 31], [10, 1]] as const) {
      const next = studyDayStart(new Date(2026, month, day, 12), 1, 4);
      expect(next.getHours()).toBe(4);
      expect(studyDayNumber(next, 4) - studyDayNumber(new Date(2026, month, day, 12), 4)).toBe(1);
    }
  });
});

describe("studyDateExpr", () => {
  it("names the same day as studyDayStart, at any hour setting", () => {
    const moments = [at(10, 0), at(10, 3, 59), at(10, 4), at(10, 23, 59), new Date(2026, 10, 1, 4, 30), new Date(2026, 2, 8, 3, 30)];
    for (const hour of [0, 4, 23]) {
      setDayStartHour(hour);
      for (const moment of moments) {
        const row = db.get<{ day: string }>(sql`select ${studyDateExpr(sql`${moment.getTime() / 1000}`)} as day`);
        expect(row.day).toBe(toLocalDateKey(studyDayStart(moment)));
      }
    }
  });
});

describe("the day start setting", () => {
  it("is 4 AM until changed, and takes whole hours only", () => {
    expect(getDayStartHour()).toBe(4);
    expect(setDayStartHour(0)).toEqual({ dayStartHour: 0 });
    expect(getDayStartHour()).toBe(0);
    for (const hour of [-1, 24, 4.5, "4", null, undefined]) expect(setDayStartHour(hour)).toHaveProperty("error");
    expect(getDayStartHour()).toBe(0);
  });
});

describe("a day of study", () => {
  it("brings a card due that evening up as the day starts, and not before", () => {
    vi.useFakeTimers();
    vi.setSystemTime(at(10, 3, 59));
    const id = addStudiedCard(at(10, 22));
    expect(getNextDueCard({ type: "all" })).toBeUndefined();
    vi.setSystemTime(at(10, 4));
    expect(getNextDueCard({ type: "all" })?.id).toBe(id);
    setDayStartHour(6);
    expect(getNextDueCard({ type: "all" })).toBeUndefined();
  });

  it("counts a review after midnight for the day before, and serves it again that morning", () => {
    vi.useFakeTimers();
    vi.setSystemTime(at(10, 1));
    const id = addStudiedCard(at(9, 12));
    db.update(card).set({ box: 1, streak: 1 }).run();
    recordReview(id, "pass", "title");
    expect(db.select().from(reviewLog).get()!.boxAfter).toBe(2);
    // SQLite stamps the row itself, so it never sees the fake clock.
    db.update(reviewLog).set({ reviewedAt: at(10, 1) }).run();
    expect(getReviewTimeline("7").map((entry) => entry.date)).toEqual(["2026-09-09"]);
    expect(getReviewForecast().days.map((entry) => entry.count).slice(0, 3)).toEqual([0, 1, 0]);
    expect(getNextDueCard({ type: "all" })).toBeUndefined();
    vi.setSystemTime(at(10, 4));
    expect(getNextDueCard({ type: "all" })?.id).toBe(id);
  });
});
