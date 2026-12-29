import { afterEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, card, cardTrack, deck, deckCard, myDeck, reviewLog, song } from "../db/schema.ts";
import { getDueCardCount, getDueCounts, getNewCardsTodayInfo, getPracticeCard } from "./cards.ts";
import { deleteManualDeck, listArtistDecks } from "./decks.ts";
import { getOrCreateArtist, upsertAnime, upsertSong } from "./lookup.ts";
import { addMyDeck, DEFAULT_NEW_CARDS_PER_DAY, listMyDecks, myDecksDue, parseDeckRef, parseNewCardsPerDay, removeMyDeck, setMyDeckNewCards } from "./myDecks.ts";
import { recordReview } from "./study.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

const ALL = { type: "all" } as const;
let nextAniListId = 1;

function addCard(artistName: string, values: Partial<typeof card.$inferInsert> = {}) {
  const aniListId = nextAniListId++;
  const animeId = upsertAnime({ aniListId, animethemesId: null, titleRomaji: `A${aniListId}`, titleEnglish: null, titleNative: null }).id;
  const artistId = getOrCreateArtist(artistName).id;
  const songId = upsertSong({ animeId, artistId, title: "S", themeSlot: "OP1", animethemesThemeId: null }).id;
  const id = db.insert(card).values({ songId, animethemesAudioUrl: "https://a/x.ogg", nextReviewAt: new Date(0), ...values }).returning().get().id;
  return { id, artist: { type: "artist" as const, id: artistId }, anime: { type: "anime" as const, id: animeId } };
}

afterEach(() => {
  for (const table of [myDeck, reviewLog, cardTrack, deckCard, deck, card, song, anime]) db.delete(table).run();
});

describe("My decks", () => {
  it("keeps everything out of Study until a deck is added, started cards included", () => {
    addCard("Yui", { box: 3 });
    addCard("Yui");
    expect(getDueCardCount(ALL, true)).toBe(0);
    expect(getPracticeCard(ALL)).toBeUndefined();
    expect(myDecksDue()).toEqual({ decks: 0, due: 0, new: 0 });
  });

  it("covers an artist's later songs too, and nobody else's", () => {
    const { artist } = addCard("Yui", { box: 3 });
    addCard("Other");
    expect(addMyDeck(artist)).toBe(true);
    expect(getDueCounts(ALL)).toEqual({ new: 0, learning: 0, review: 1 });
    addCard("Yui");
    expect(getDueCounts(ALL)).toEqual({ new: 1, learning: 0, review: 1 });
    expect(getNewCardsTodayInfo(artist)).toEqual({ introduced: 0, limit: DEFAULT_NEW_CARDS_PER_DAY });
  });

  it("splits new, learning and review, and counts a card in two decks once under Study all", () => {
    const first = addCard("Yui");
    addCard("Yui", { box: 2 });
    recordReview(first.id, "fail");
    addMyDeck(first.artist);
    addMyDeck(first.anime);
    const { decks, all } = listMyDecks();
    expect(all).toEqual({ new: 0, learning: 1, review: 1 });
    expect(decks.map((entry) => [entry.type, entry.cardCount, entry.due])).toEqual([
      ["anime", 1, { new: 0, learning: 1, review: 0 }],
      ["artist", 2, { new: 0, learning: 1, review: 1 }],
    ]);
  });

  it("counts a deck with its own grading for Home but not for Study all", () => {
    const { id } = addCard("Yui", { box: 4 });
    const deckId = db.insert(deck).values({ name: "Songs", gradingCriterion: "song" }).returning().get().id;
    db.insert(deckCard).values({ deckId, cardId: id }).run();
    addMyDeck({ type: "created", id: deckId });
    expect(getDueCardCount(ALL)).toBe(0);
    expect(listMyDecks().decks[0]).toMatchObject({ label: "Songs", criterion: "song", due: { new: 1, learning: 0, review: 0 } });
    expect(myDecksDue()).toEqual({ decks: 1, due: 1, new: 1 });
  });

  it("removing one keeps the cards and their progress", () => {
    const { id, artist } = addCard("Yui", { box: 3 });
    addMyDeck(artist);
    expect(removeMyDeck(artist)).toBe(true);
    expect(getDueCardCount(ALL)).toBe(0);
    expect(db.select().from(card).where(eq(card.id, id)).get()!.box).toBe(3);
  });

  it("keeps the number when added twice, and refuses a deck that does not exist", () => {
    const { artist } = addCard("Yui");
    addMyDeck(artist);
    setMyDeckNewCards(artist, 12);
    addMyDeck(artist);
    expect(listMyDecks().decks[0]!.newCardsPerDay).toBe(12);
    expect(addMyDeck({ type: "created", id: 999 })).toBe(false);
    expect(setMyDeckNewCards({ type: "anime", id: 999 }, 3)).toBe(false);
  });

  it("forgets a created deck once it is deleted", () => {
    const id = db.insert(deck).values({ name: "Gone" }).returning().get().id;
    addMyDeck({ type: "created", id });
    deleteManualDeck(id);
    expect(db.select().from(myDeck).all()).toEqual([]);
  });

  it("marks only its own decks as due on the Decks page", () => {
    const { artist } = addCard("Mine", { box: 2 });
    addCard("Zother", { box: 2 });
    addMyDeck(artist);
    expect(listArtistDecks(1).items.map((item) => [item.name, item.inMyDecks, item.dueCount])).toEqual([
      ["Mine", true, 1],
      ["Zother", false, 0],
    ]);
  });
});

describe("request checks", () => {
  it.each([[null], [{}], [{ type: "all", id: 1 }], [{ type: "artist", id: "1" }], [{ type: "artist", id: 0 }], [{ type: "artist", id: 1.5 }]])("refuses deck %j", (body) => {
    expect(parseDeckRef(body)).toHaveProperty("error");
  });
  it.each([[0], [20], [999]])("accepts %j new cards", (value) => expect(parseNewCardsPerDay(value)).toBe(value));
  it.each([[-1], [1.5], [1000], ["5"], [null], [Number.NaN]])("refuses %j new cards", (value) => {
    expect(parseNewCardsPerDay(value)).toHaveProperty("error");
  });
});
