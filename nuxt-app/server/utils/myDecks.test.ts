import { afterEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, card, cardTrack, deck, deckCard, myDeck, reviewLog, song } from "../db/schema.ts";
import { getDueCardCount, getDueCounts, getNewCardsTodayInfo, getNextDueCard, getPracticeCard } from "./cards.ts";
import { studyDayStart } from "./dayStart.ts";
import { deleteManualDeck, listArtistDecks } from "./decks.ts";
import { getOrCreateArtist, upsertAnime, upsertSong } from "./lookup.ts";
import {
  addMyDeck,
  DEFAULT_NEW_CARDS_PER_DAY,
  getMyDeckEntries,
  getMyDeckOptions,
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
  setMyDeckOptions,
} from "./myDecks.ts";
import { getStudyDay } from "./studyDay.ts";
import { trackPopulationCondition } from "./newCards.ts";
import { recordReview, recordRound } from "./study.ts";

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
    addMyDeck(first.artist);
    recordReview(first.id, "fail");
    expect(getDueCounts(first.artist).learning).toBe(1);
    expect(getDueCounts(first.artist, "title", false, null, [first.id]).learning).toBe(0);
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

describe("a deck that learns several things", () => {
  it("asks a card only for what is still due of it", () => {
    const known = addCard("Yui", { box: 4, nextReviewAt: new Date(Date.now() + 86_400_000) });
    addMyDeck(known.artist, "title+artist");
    expect(getNextDueCard(known.artist, false, "title+artist")!.asks).toEqual([{ category: "artist", kind: "new", box: 1, streak: 0 }]);

    const fresh = addCard("Yui");
    recordRound(known.id, { artist: "pass" });
    const next = getNextDueCard(known.artist, false, "title+artist", null, [], [known.id])!;
    expect(next.id).toBe(fresh.id);
    expect(next.asks.map((ask) => ask.category)).toEqual(["title", "artist"]);
  });

  it("marks each part on its own schedule, shared with the decks that learn only that", () => {
    const { id, artist } = addCard("Yui");
    addMyDeck(artist, "title+artist");
    addMyDeck(artist, "artist");
    recordRound(id, { title: "pass", artist: "fail" });
    expect(db.select().from(card).where(eq(card.id, id)).get()!.streak).toBe(1);
    expect(listMyDecks().decks.map((entry) => [entry.criterion, entry.due, entry.dueBy.length])).toEqual([
      ["title+artist", { new: 0, learning: 2, review: 0 }, 2],
      ["artist", { new: 0, learning: 1, review: 0 }, 1],
    ]);
    // Three rows between two versions, but only two things to learn.
    expect(myDecksDue()).toEqual({ decks: 2, due: 2, new: 0 });
    expect(listArtistDecks(1).items[0]).toMatchObject({ dueCount: 2, passRate: 0.5 });
  });

  it("hides the picture for one version of a deck only, and marks no card", () => {
    const { id, artist: ref } = addCard("Yui");
    addMyDeck(ref, "title");
    addMyDeck(ref, "artist");
    expect(setMyDeckOptions({ ...ref, criterion: "title" }, { pictureStyle: "random" })).toBe(true);
    expect(setMyDeckOptions({ ...ref, criterion: "song" }, { pictureStyle: "blur" })).toBe(false);
    expect(getMyDeckOptions({ ...ref, criterion: "title" }).pictureStyle).toBe("random");
    expect(getMyDeckOptions({ ...ref, criterion: "artist" }).pictureStyle).toBeNull();
    expect(listMyDecks().decks.map((entry) => entry.pictureStyle)).toEqual(["random", null]);
    expect(db.select().from(card).where(eq(card.id, id)).get()!.audioFirst).toBe(false);
  });

  it("keeps Random start and Auto Reveal for each version of a deck", () => {
    const { artist } = addCard("Yui");
    addMyDeck(artist, "title");
    addMyDeck(artist, "artist");
    const title = { ...artist, criterion: "title" as const };
    expect(getMyDeckOptions(title)).toEqual({ pictureStyle: null, randomStart: false, autoReveal: null });
    setMyDeckOptions(title, { pictureStyle: "blind" });
    setMyDeckOptions(title, { randomStart: true });
    setMyDeckOptions(title, { autoReveal: { mode: "both", seconds: 8 } });
    expect(getMyDeckOptions(title)).toEqual({ pictureStyle: "blind", randomStart: true, autoReveal: { mode: "both", seconds: 8 } });
    expect(getMyDeckOptions({ ...artist, criterion: "artist" })).toEqual({ pictureStyle: null, randomStart: false, autoReveal: null });
    expect(listMyDecks().decks.map((entry) => entry.randomStart)).toEqual([true, false]);
  });

  it("spreads one daily number over everything it learns, a card at a time", () => {
    const { artist } = addCard("Yui");
    for (let i = 0; i < 4; i += 1) addCard("Yui");
    addMyDeck(artist, "title+artist");
    setMyDeckNewCards({ ...artist, criterion: "title+artist" }, 4);
    expect(getDueCounts(artist, "title+artist")).toEqual({ new: 4, learning: 0, review: 0 });
    const first = getNextDueCard(artist, false, "title+artist")!;
    expect(first.asks).toHaveLength(2);
    recordRound(first.id, { title: "fail", artist: "fail" });
    expect(getNewCardsTodayInfo(artist, "title+artist")).toEqual({ introduced: 2, limit: 4 });
    expect(getDueCounts(artist, "title+artist")).toEqual({ new: 2, learning: 2, review: 0 });
  });

  it("puts only its anime titles in Study all", () => {
    const { id, artist } = addCard("Yui");
    addMyDeck(artist, "title+artist");
    expect(getDueCounts(ALL)).toEqual({ new: 1, learning: 0, review: 0 });
    expect(getNextDueCard(ALL)!.asks.map((ask) => ask.category)).toEqual(["title"]);
    recordRound(id, { title: "pass", artist: "pass" });
    expect(getDueCounts(ALL)).toEqual({ new: 0, learning: 1, review: 0 });
  });

  it("practices all of it once nothing is due", () => {
    const { artist } = addCard("Yui", { box: 3, nextReviewAt: new Date(Date.now() + 86_400_000) });
    addMyDeck(artist, "title+slot");
    expect(getPracticeCard(artist, "title+slot")!.asks.map((ask) => ask.category)).toEqual(["title", "slot"]);
  });
});

describe("a finished day", () => {
  const passes = (id: number, category: "title" | "artist" = "title") => {
    for (let i = 0; i < 3; i++) recordReview(id, "pass", category);
  };

  it("is null while anything is due, then counts today's cards and says when more comes", () => {
    const first = addCard("Yui");
    addMyDeck(first.artist);
    expect(getStudyDay(first.artist, "title")).toBeNull();
    passes(first.id);
    const day = getStudyDay(first.artist, "title")!;
    expect(day.studied).toBe(1);
    expect(day.nextAt!.getTime()).toBe(studyDayStart(db.select().from(card).get()!.nextReviewAt).getTime());
    expect(listMyDecks()).toMatchObject({ decks: [{ day: { studied: 1 } }], allDay: { studied: 1 } });
  });

  it("brings held back new cards when the next day starts, unless the deck adds none", () => {
    const first = addCard("Yui");
    addCard("Yui");
    addMyDeck(first.artist);
    setMyDeckNewCards({ ...first.artist, criterion: "title" }, 1);
    passes(getNextDueCard(first.artist)!.id);
    expect(getStudyDay(first.artist, "title")).toEqual({ studied: 1, nextAt: studyDayStart(new Date(), 1) });
    setMyDeckNewCards({ ...first.artist, criterion: "title" }, 0);
    expect(getStudyDay(first.artist, "title")!.nextAt).not.toEqual(studyDayStart(new Date(), 1));
  });

  it("reads each grading's own schedule, and skips known cards", () => {
    const { id, artist } = addCard("Yui");
    addMyDeck(artist, "artist");
    passes(id, "artist");
    const { nextReviewAt } = db.select().from(cardTrack).get()!;
    expect(getStudyDay(artist, "artist")).toEqual({ studied: 1, nextAt: studyDayStart(nextReviewAt) });
    db.update(card).set({ known: true }).run();
    expect(getStudyDay(artist, "artist")).toEqual({ studied: 1, nextAt: null });
  });
});

describe("request checks", () => {
  it("needs a grading to name an entry", () => {
    expect(parseMyDeckRef({ type: "artist", id: 1, criterion: "title+song" })).toEqual({ type: "artist", id: 1, criterion: "title+song" });
    for (const criterion of [undefined, "both", "song+title", null]) expect(parseMyDeckRef({ type: "artist", id: 1, criterion })).toHaveProperty("error");
    expect(parseMyDeckRef(null)).toHaveProperty("error");
  });

  it("takes a number or a grading to change", () => {
    expect(parseMyDeckChange({ newCardsPerDay: 3 })).toEqual({ newCardsPerDay: 3 });
    expect(parseMyDeckChange({ newCriterion: "song" })).toEqual({ newCriterion: "song" });
    expect(parseMyDeckChange({ newCriterion: "both" })).toHaveProperty("error");
    expect(parseMyDeckChange({ pictureStyle: "random" })).toEqual({ options: { pictureStyle: "random" } });
    expect(parseMyDeckChange({ pictureStyle: null })).toEqual({ options: { pictureStyle: null } });
    expect(parseMyDeckChange({ pictureStyle: "sepia" })).toHaveProperty("error");
    expect(parseMyDeckChange({ randomStart: false })).toEqual({ options: { randomStart: false } });
    expect(parseMyDeckChange({ randomStart: "yes" })).toHaveProperty("error");
    expect(parseMyDeckChange({ autoReveal: { mode: "info", seconds: 30, extra: 1 } })).toEqual({ options: { autoReveal: { mode: "info", seconds: 30 } } });
    for (const autoReveal of [null, "info", { mode: "video", seconds: 5 }, { mode: "info", seconds: 0 }, { mode: "info", seconds: 31 }, { mode: "info", seconds: 2.5 }, { mode: "info" }]) {
      expect(parseMyDeckChange({ autoReveal })).toHaveProperty("error");
    }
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
