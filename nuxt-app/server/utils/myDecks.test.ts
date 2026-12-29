import { afterEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, card, cardTrack, deck, deckCard, myDeck, reviewLog, song } from "../db/schema.ts";
import { getDueCardCount, getDueCounts, getDueKind, getNewCardsTodayInfo, getPracticeCard } from "./cards.ts";
import { deleteManualDeck, listArtistDecks } from "./decks.ts";
import { getOrCreateArtist, upsertAnime, upsertSong } from "./lookup.ts";
import {
  addMyDeck,
  DEFAULT_NEW_CARDS_PER_DAY,
  getMyDeckEntries,
  listMyDecks,
  myDecksDue,
  parseDeckRef,
  parseMyDeckChange,
  parseMyDeckRef,
  parseNewCardsPerDay,
  removeMyDeck,
  resolveStudyCriterion,
  setMyDeckCriterion,
  setMyDeckNewCards,
} from "./myDecks.ts";
import { trackPopulationCondition } from "./newCards.ts";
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
    expect(getDueKind(first.id, "title")).toBe("new");
    recordReview(first.id, "fail");
    expect(getDueKind(first.id, "title")).toBe("learning");
    expect(getDueKind(first.id, "song")).toBe("new");
    expect(getDueCounts(first.artist, "title", false, null, [first.id]).learning).toBe(0);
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
    expect(removeMyDeck({ ...artist, criterion: "title" })).toBe(true);
    expect(getDueCardCount(ALL)).toBe(0);
    expect(db.select().from(card).where(eq(card.id, id)).get()!.box).toBe(3);
  });

  it("keeps the number when added twice, and refuses a deck that does not exist", () => {
    const { artist } = addCard("Yui");
    addMyDeck(artist);
    setMyDeckNewCards({ ...artist, criterion: "title" }, 12);
    addMyDeck(artist);
    expect(listMyDecks().decks[0]!.newCardsPerDay).toBe(12);
    expect(addMyDeck({ type: "created", id: 999 })).toBe(false);
    expect(setMyDeckNewCards({ type: "anime", id: 999, criterion: "title" }, 3)).toBe(false);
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
    expect(listArtistDecks(1).items.map((item) => [item.name, item.studiedOn, item.dueCount])).toEqual([
      ["Mine", ["title"], 1],
      ["Zother", [], 0],
    ]);
  });
});

describe("one deck with several gradings", () => {
  it("keeps each version's cards, progress and daily number apart", () => {
    const { id, artist } = addCard("Yui");
    addCard("Yui");
    addMyDeck(artist);
    addMyDeck(artist, "song");
    setMyDeckNewCards({ ...artist, criterion: "song" }, 1);
    recordReview(id, "fail", "title");
    expect(listMyDecks().decks.map((entry) => [entry.criterion, entry.newCardsPerDay, entry.due])).toEqual([
      ["title", DEFAULT_NEW_CARDS_PER_DAY, { new: 1, learning: 1, review: 0 }],
      ["song", 1, { new: 1, learning: 0, review: 0 }],
    ]);
    expect(getDueCardCount(ALL)).toBe(2);
    expect(listArtistDecks(1).items[0]).toMatchObject({ studiedOn: ["title", "song"], dueCount: 3, passRate: 0 });

    removeMyDeck({ ...artist, criterion: "title" });
    expect(getMyDeckEntries(artist)).toEqual([{ criterion: "song", newCardsPerDay: 1 }]);
    expect(getDueCardCount(ALL)).toBe(0);
  });

  it("changes a grading in place, and back again without losing progress", () => {
    const { id, artist } = addCard("Yui", { box: 3 });
    addMyDeck(artist);
    setMyDeckNewCards({ ...artist, criterion: "title" }, 12);
    expect(setMyDeckCriterion({ ...artist, criterion: "title" }, "song")).toBe("saved");
    expect(listMyDecks().decks).toMatchObject([{ criterion: "song", newCardsPerDay: 12, due: { new: 1, learning: 0, review: 0 } }]);
    expect(setMyDeckCriterion({ ...artist, criterion: "song" }, "title")).toBe("saved");
    expect(listMyDecks().decks[0]!.due).toEqual({ new: 0, learning: 0, review: 1 });
    expect(db.select().from(card).where(eq(card.id, id)).get()!.box).toBe(3);
  });

  it("refuses a grading the deck already has, or a deck that is not there", () => {
    const { artist } = addCard("Yui");
    addMyDeck(artist);
    addMyDeck(artist, "song");
    expect(setMyDeckCriterion({ ...artist, criterion: "title" }, "song")).toBe("taken");
    expect(setMyDeckCriterion({ ...artist, criterion: "artist" }, "title")).toBe("missing");
  });

  it("opens the grading asked for, else the deck's first, else the one it starts on", () => {
    const { artist } = addCard("Yui");
    const id = db.insert(deck).values({ name: "All", gradingCriterion: "title+song" }).returning().get().id;
    expect(resolveStudyCriterion(ALL, null)).toBe("title");
    expect(resolveStudyCriterion(ALL, "song")).toBe("song");
    expect(resolveStudyCriterion(artist, null)).toBe("title");
    expect(resolveStudyCriterion({ type: "created", id }, null)).toBe("title+song");
    addMyDeck({ type: "created", id });
    expect(getMyDeckEntries({ type: "created", id })[0]!.criterion).toBe("title+song");
    addMyDeck(artist, "artist");
    addMyDeck(artist, "title");
    expect(resolveStudyCriterion(artist, null)).toBe("artist");
    expect(resolveStudyCriterion(artist, "title")).toBe("title");
  });

  it("counts a track's cards from My decks and from its own reviews", () => {
    const inTrack = () => db.select({ id: card.id }).from(card).where(trackPopulationCondition("song")).all().length;
    const { artist } = addCard("Yui");
    const other = addCard("Other");
    expect(inTrack()).toBe(0);
    recordReview(other.id, "pass", "song");
    expect(inTrack()).toBe(1);
    addMyDeck(artist, "song");
    expect(inTrack()).toBe(2);
    expect(trackPopulationCondition("title")).toBeUndefined();
  });
});

describe("request checks", () => {
  it("needs a grading to name an entry", () => {
    expect(parseMyDeckRef({ type: "artist", id: 1, criterion: "title+song" })).toEqual({ type: "artist", id: 1, criterion: "title+song" });
    for (const criterion of [undefined, "slot", "song+title", null]) expect(parseMyDeckRef({ type: "artist", id: 1, criterion })).toHaveProperty("error");
    expect(parseMyDeckRef(null)).toHaveProperty("error");
  });

  it("takes a number or a grading to change", () => {
    expect(parseMyDeckChange({ newCardsPerDay: 3 })).toEqual({ newCardsPerDay: 3 });
    expect(parseMyDeckChange({ newCriterion: "song" })).toEqual({ newCriterion: "song" });
    expect(parseMyDeckChange({ newCriterion: "slot" })).toHaveProperty("error");
    expect(parseMyDeckChange({})).toHaveProperty("error");
  });

  it.each([[null], [{}], [{ type: "all", id: 1 }], [{ type: "artist", id: "1" }], [{ type: "artist", id: 0 }], [{ type: "artist", id: 1.5 }]])("refuses deck %j", (body) => {
    expect(parseDeckRef(body)).toHaveProperty("error");
  });
  it.each([[0], [20], [999]])("accepts %j new cards", (value) => expect(parseNewCardsPerDay(value)).toBe(value));
  it.each([[-1], [1.5], [1000], ["5"], [null], [Number.NaN]])("refuses %j new cards", (value) => {
    expect(parseNewCardsPerDay(value)).toHaveProperty("error");
  });
});
