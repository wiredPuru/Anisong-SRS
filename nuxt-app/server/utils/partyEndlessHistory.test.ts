import { expect, it, vi } from "vitest";
import { SERIES_WAIT } from "./endlessSpacing.ts";
import { loadEndlessPlays, storeEndlessPlay } from "./partyEndlessHistory.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

it("keeps the last 100 songs in the order they played", () => {
  for (let i = 1; i <= SERIES_WAIT + 5; i++) storeEndlessPlay({ aniListId: i % 2 ? i : null, title: `Show ${i}`, artist: "LiSA" });
  const plays = loadEndlessPlays();
  expect(plays).toHaveLength(SERIES_WAIT);
  expect(plays[0]).toEqual({ aniListId: null, title: "Show 6", artist: "LiSA" });
  expect(plays.at(-1)!.title).toBe(`Show ${SERIES_WAIT + 5}`);
});
