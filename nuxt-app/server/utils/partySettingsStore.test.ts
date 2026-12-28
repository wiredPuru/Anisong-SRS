import { expect, it, vi } from "vitest";
import { DEFAULT_PARTY_OPTIONS } from "./partyOptions.ts";
import { loadPartyOptions, loadScoresOnReveal, storePartyOptions, storeScoresOnReveal } from "./partySettingsStore.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

it("remembers the party options beside the other settings", () => {
  expect(loadPartyOptions()).toBeNull();
  storeScoresOnReveal(true);
  expect(loadPartyOptions()).toBeNull();
  const options = { ...DEFAULT_PARTY_OPTIONS, songArtistColors: true };
  storePartyOptions(options);
  expect(loadPartyOptions()).toEqual(options);
  expect(loadScoresOnReveal()).toBe(true);
});
