import { describe, expect, it, vi } from "vitest";
import { loadSavedRules, storeSavedRules } from "./partyRulesStore.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

describe("saved rules", () => {
  it("starts empty, remembers the text, and replaces it", () => {
    expect(loadSavedRules().text).toBe("");
    storeSavedRules("Buzz first.\nNo cheating.");
    expect(loadSavedRules().text).toBe("Buzz first.\nNo cheating.");
    const colors = [{ start: 0, end: 2, color: "#77dd99" }];
    storeSavedRules("+2 anime", colors);
    expect(loadSavedRules()).toEqual({ text: "+2 anime", colors });
    storeSavedRules("");
    expect(loadSavedRules().text).toBe("");
  });
});
