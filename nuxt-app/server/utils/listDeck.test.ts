import { afterEach, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { deck, myDeck } from "../db/schema.ts";
import { createManualDeck, deleteManualDeck, renameManualDeck } from "./decks.ts";
import { findListDeck, openListDeck, parseListOwner } from "./listDeck.ts";
import { DEFAULT_NEW_CARDS_PER_DAY, getMyDeckEntries, removeMyDeck } from "./myDecks.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

afterEach(() => {
  db.delete(myDeck).run();
  db.delete(deck).run();
});

const mine = { aniList: "Yui", mal: null };
const ref = (id: number) => ({ type: "created" as const, id });

it("makes a deck named after the list and adds it to My decks", () => {
  expect(findListDeck(mine)).toEqual({ deckId: null, name: "Yui's AniList", cardCount: 0 });
  const made = openListDeck(mine);
  expect(made).toMatchObject({ name: "Yui's AniList", created: true });
  expect(getMyDeckEntries(ref(made.deckId))).toEqual([{ criterion: "title", newCardsPerDay: DEFAULT_NEW_CARDS_PER_DAY }]);
});

it("finds the same deck again, whatever it is called now and however the name was typed", () => {
  const { deckId } = openListDeck(mine);
  renameManualDeck(deckId, "My shows");
  expect(openListDeck({ aniList: "YUI", mal: null })).toEqual({ deckId, name: "My shows", created: false });
});

it("leaves a deck the user took out of My decks out of it", () => {
  const { deckId } = openListDeck(mine);
  removeMyDeck({ ...ref(deckId), criterion: "title" });
  openListDeck(mine);
  expect(getMyDeckEntries(ref(deckId))).toEqual([]);
});

it("makes a new one after the old one was deleted", () => {
  const { deckId } = openListDeck(mine);
  deleteManualDeck(deckId);
  expect(openListDeck(mine)).toMatchObject({ name: "Yui's AniList", created: true });
});

it("never takes over a deck of that name the user made", () => {
  createManualDeck("Yui's AniList");
  expect(openListDeck(mine)).toMatchObject({ name: "Yui's AniList 2", created: true });
});

it("keeps each list, and two lists together, apart", () => {
  const names = [mine, { aniList: null, mal: "Yui" }, { aniList: "Yui", mal: "Mio" }].map((owner) => openListDeck(owner).name);
  expect(names).toEqual(["Yui's AniList", "Yui's MyAnimeList", "Yui's AniList + Mio's MyAnimeList"]);
});

it("needs a username", () => {
  expect(parseListOwner({ aniList: " Yui ", mal: "" })).toEqual({ aniList: "Yui", mal: null });
  for (const bad of [null, {}, { aniList: " " }, { mal: 4 }, { aniList: "x".repeat(65) }]) expect(parseListOwner(bad)).toHaveProperty("error");
});
