import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { anime, card, deck, deckCard, song } from "../db/schema.ts";
import { getOrCreateArtist, upsertAnime, upsertSong } from "./lookup.ts";
import { hostCoverUrl, LIBRARY_PAGE_SIZE, listLibrary, parseLibraryQuery, type LibraryQuery } from "./partyLibrary.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

function addCard(aniListId: number, title: string, slot: string, artistName: string, songTitle: string) {
  const show = upsertAnime({ aniListId, animethemesId: null, titleRomaji: title, titleEnglish: null, titleNative: null });
  const track = upsertSong({ animeId: show.id, artistId: getOrCreateArtist(artistName).id, title: songTitle, themeSlot: slot, animethemesThemeId: null });
  const row = db.insert(card).values({ songId: track.id, animethemesAudioUrl: "https://a.animethemes.moe/x.ogg" }).returning().get();
  return { cardId: row.id, animeId: show.id, artistId: track.artistId };
}

function addDeck(name: string, cardIds: number[]) {
  const { id } = db.insert(deck).values({ name }).returning().get();
  for (const cardId of cardIds) db.insert(deckCard).values({ deckId: id, cardId }).run();
  return id;
}

const query = (overrides: Partial<LibraryQuery>): LibraryQuery => ({ view: "songs", group: null, q: "", page: 1, ...overrides });
const counts = (overrides: Partial<LibraryQuery>) => listLibrary(query(overrides)).groups.map((row) => [row.label, row.cardCount]);
const titles = (overrides: Partial<LibraryQuery>) => listLibrary(query(overrides)).songs.map((row) => row.songTitle);

afterEach(() => {
  for (const table of [deckCard, deck, card, song, anime]) db.delete(table).run();
});

describe("listLibrary", () => {
  it("is empty for an empty library", () => {
    expect(listLibrary(query({ view: "artist" }))).toEqual({ groups: [], songs: [], total: 0, hasMore: false });
    expect(listLibrary(query({}))).toEqual({ groups: [], songs: [], total: 0, hasMore: false });
  });

  it("lists artists, anime and decks with their song counts, by name in any case", () => {
    const a = addCard(1, "zebra", "OP1", "yui", "One");
    const b = addCard(1, "zebra", "ED1", "Aimer", "Two");
    addCard(2, "Apple", "OP1", "yui", "Three");
    addDeck("Party", [a.cardId, b.cardId]);
    addDeck("Again", [a.cardId]);
    addDeck("Empty", []);
    expect(counts({ view: "artist" })).toEqual([["Aimer", 1], ["yui", 2]]);
    expect(counts({ view: "anime" })).toEqual([["Apple", 1], ["zebra", 2]]);
    expect(counts({ view: "created" })).toEqual([["Again", 1], ["Party", 2]]);
  });

  it("searches each view by its own name", () => {
    const a = addCard(1, "Zebra", "OP1", "yui", "One");
    addCard(2, "Apple", "OP1", "Aimer", "Two");
    addDeck("Party", [a.cardId]);
    expect(counts({ view: "artist", q: "YU" })).toEqual([["yui", 1]]);
    expect(counts({ view: "anime", q: "zeb" })).toEqual([["Zebra", 1]]);
    expect(counts({ view: "created", q: "nope" })).toEqual([]);
    expect(titles({ q: "aimer" })).toEqual(["Two"]);
  });

  it("lists and searches the songs inside an artist, an anime and a deck", () => {
    const a = addCard(1, "Zebra", "OP1", "yui", "One");
    const b = addCard(1, "Zebra", "ED1", "Aimer", "Two");
    const c = addCard(2, "Apple", "OP1", "yui", "Three");
    const deckId = addDeck("Party", [b.cardId, c.cardId]);
    expect(titles({ group: { type: "artist", id: a.artistId } })).toEqual(["Three", "One"]);
    expect(titles({ group: { type: "anime", id: a.animeId } })).toEqual(["Two", "One"]);
    expect(titles({ group: { type: "created", id: deckId } })).toEqual(["Three", "Two"]);
    expect(titles({ group: { type: "created", id: deckId }, q: "two" })).toEqual(["Two"]);
  });

  it("pages without repeating or dropping a row", () => {
    for (let i = 0; i < LIBRARY_PAGE_SIZE + 3; i++) addCard(i + 1, `Show ${i}`, "OP1", `Artist ${i}`, `Song ${i}`);
    for (const view of ["songs", "artist"] as const) {
      const [first, second] = [1, 2].map((page) => listLibrary(query({ view, page })));
      const ids = [first!, second!].flatMap((page) => [...page.songs.map((row) => row.cardId), ...page.groups.map((row) => row.id)]);
      expect(new Set(ids).size).toBe(LIBRARY_PAGE_SIZE + 3);
      expect([first!.hasMore, second!.hasMore, first!.total]).toEqual([true, false, LIBRARY_PAGE_SIZE + 3]);
    }
  });

  it("sends no clip URL or file path", () => {
    addCard(1, "Zebra", "OP1", "yui", "One");
    expect(JSON.stringify(listLibrary(query({})))).not.toContain("x.ogg");
  });
});

describe("parseLibraryQuery", () => {
  it("fills in defaults and trims the search", () => {
    expect(parseLibraryQuery({ view: "artist", q: " a " })).toEqual({ view: "artist", group: null, q: "a", page: 1 });
  });

  it("rejects an unknown view or group", () => {
    for (const body of [null, {}, { view: "x" }, { view: "songs", group: { type: "all", id: 1 } }, { view: "songs", group: { type: "anime", id: 0 } }, { view: "songs", group: 3 }]) {
      expect(parseLibraryQuery(body)).toHaveProperty("error");
    }
  });
});

describe("hostCoverUrl", () => {
  it("points a saved cover at the host door and leaves others alone", () => {
    expect(hostCoverUrl("/api/anime/cover?id=1&v=a.jpg")).toBe("/api/party/host/library/cover?id=1&v=a.jpg");
    expect(hostCoverUrl("https://s4.anilist.co/a.jpg")).toBe("https://s4.anilist.co/a.jpg");
    expect(hostCoverUrl(null)).toBeNull();
  });
});
