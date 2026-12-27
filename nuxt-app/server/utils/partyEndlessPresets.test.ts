import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { deck, partyEndlessPreset } from "../db/schema.ts";
import { createManualDeck, deleteManualDeck } from "./decks.ts";
import { createEndlessPreset, deleteEndlessPreset, listEndlessPresets, updateEndlessPreset } from "./partyEndlessPresets.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

const settings = { difficulties: { easy: 60, hard: 40 }, downloadedOnly: true, outsideLibrary: false, deckId: null, filters: { yearMin: 2000, yearMax: 2009 } };

function create(name: string, change: Record<string, unknown> = {}): number {
  const result = createEndlessPreset({ name, settings: { ...settings, ...change } });
  if ("error" in result) throw new Error(result.error);
  return result.id;
}

afterEach(() => {
  db.delete(partyEndlessPreset).run();
  db.delete(deck).run();
});

describe("endless presets", () => {
  it("saves and lists a setup with its filters", () => {
    const id = create("  2000s  ");
    expect(listEndlessPresets()).toMatchObject([{ id, name: "2000s", deck: null, settings: { difficulties: { easy: 60, hard: 40 }, downloadedOnly: true, popularity: "any", filters: { yearMin: 2000, yearMax: 2009 } } }]);
  });

  it("names the deck as it is now, and none once it is deleted", () => {
    const made = createManualDeck("Bangers");
    if (!("deck" in made)) throw new Error("no deck");
    create("Mine", { deckId: made.deck.id });
    expect(listEndlessPresets()[0]!.deck).toEqual({ id: made.deck.id, label: "Bangers", cardCount: 0 });
    deleteManualDeck(made.deck.id);
    expect(listEndlessPresets()[0]).toMatchObject({ deck: null, settings: { deckId: made.deck.id } });
  });

  it("refuses blank, long and repeated names", () => {
    create("Chill");
    expect(createEndlessPreset({ name: " ", settings })).toMatchObject({ status: 400 });
    expect(createEndlessPreset({ name: "x".repeat(41), settings })).toMatchObject({ status: 400 });
    expect(createEndlessPreset({ name: "chill", settings })).toMatchObject({ status: 409 });
  });

  it("refuses settings an endless playlist could not run", () => {
    for (const bad of [null, { ...settings, difficulties: {} }, { ...settings, difficulties: { veryEasy: 50 } }, { ...settings, deckId: "1" }, { ...settings, filters: { yearMin: 1 } }]) {
      expect(createEndlessPreset({ name: "Bad", settings: bad })).toMatchObject({ status: 400 });
    }
  });

  it("updates the settings or the name on their own", () => {
    const id = create("A");
    create("B");
    updateEndlessPreset(id, { settings: { ...settings, difficulties: null } });
    updateEndlessPreset(id, { name: "a" });
    expect(listEndlessPresets()[0]).toMatchObject({ name: "a", settings: { difficulties: null, downloadedOnly: true } });
    expect(updateEndlessPreset(id, { name: "B" })).toMatchObject({ status: 409 });
    expect(updateEndlessPreset(id, {})).toMatchObject({ status: 400 });
    expect(updateEndlessPreset(9999, { name: "C" })).toMatchObject({ status: 404 });
  });

  it("deletes", () => {
    deleteEndlessPreset(create("Gone"));
    expect(listEndlessPresets()).toEqual([]);
  });
});
