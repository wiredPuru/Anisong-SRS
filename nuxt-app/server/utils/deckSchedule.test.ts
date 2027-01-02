import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { anime, card, cardTrack, deck, deckCard, deckTrack, myDeck, reviewLog, song } from "../db/schema.ts";
import { getDueCounts, getNewCardsTodayInfo, getNextDueCard, getPracticeCard } from "./cards.ts";
import { hasOwnProgress, partsInUse, setDeckSchedule } from "./deckSchedule.ts";
import { addCardsToDeck, createManualDeck, deleteManualDeck } from "./decks.ts";
import { getOrCreateArtist, upsertAnime, upsertSong } from "./lookup.ts";
import { addMyDeck, listMyDecks, myDecksDue, parseMyDeckChange, removeMyDeck, setMyDeckNewCards } from "./myDecks.ts";
import { getCollectionHealth, getReviewForecast } from "./stats.ts";
import { recordRound } from "./study.ts";
import { studyDayStart } from "./dayStart.ts";
import { getStudyDay } from "./studyDay.ts";
import { undoRound } from "./studyUndo.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

const ALL = { type: "all" } as const;
const NONE = { new: 0, learning: 0, review: 0 };
let nextAniListId = 1;

function addCard(artistName: string, values: Partial<typeof card.$inferInsert> = {}) {
  const aniListId = nextAniListId++;
  const animeId = upsertAnime({ aniListId, animethemesId: null, titleRomaji: `A${aniListId}`, titleEnglish: null, titleNative: null }).id;
  const artistId = getOrCreateArtist(artistName).id;
  const songId = upsertSong({ animeId, artistId, title: "S", themeSlot: "OP1", animethemesThemeId: null }).id;
  const id = db.insert(card).values({ songId, animethemesAudioUrl: "https://a/x.ogg", nextReviewAt: new Date(0), ...values }).returning().get().id;
  return { id, artist: { type: "artist" as const, id: artistId }, anime: { type: "anime" as const, id: animeId } };
}

const keyOf = (ref: { type: string; id: number }) => `${ref.type}:${ref.id}`;
const cardRow = (id: number) => db.select().from(card).all().find((row) => row.id === id)!;
function review(id: number, result: "pass" | "fail", schedule: string | null = null) {
  const saved = recordRound(id, { title: result }, schedule);
  if ("notFound" in saved) throw new Error("expected a saved round");
  return saved.reviewLogIds;
}

afterEach(() => {
  for (const table of [myDeck, reviewLog, cardTrack, deckTrack, deckCard, deck, card, song, anime]) db.delete(table).run();
});

describe("a deck's own schedule", () => {
  it("starts from zero, with every card new, and leaves the shared progress alone", () => {
    const { id, artist } = addCard("Yui", { box: 4 });
    addMyDeck(artist);
    expect(setDeckSchedule(artist, "title", "fresh")).toBe(true);
    expect(getDueCounts(artist)).toEqual({ ...NONE, new: 1 });

    review(id, "fail", keyOf(artist));
    expect(cardRow(id).box).toBe(4);
    expect(getDueCounts(artist)).toEqual({ ...NONE, learning: 1 });
    expect(getNextDueCard(artist)).toMatchObject({ id, box: 1, streak: 0 });
  });

  it("starts from the shared progress, new cards staying new", () => {
    const seen = addCard("Yui", { box: 3 });
    const failed = addCard("Yui");
    addCard("Yui");
    review(failed.id, "fail");
    addMyDeck(seen.artist);
    setDeckSchedule(seen.artist, "title", "copy");
    expect(getDueCounts(seen.artist)).toEqual({ new: 1, learning: 1, review: 1 });
  });

  it("does not move when the same song is answered in another deck, or the other way round", () => {
    const { id, artist, anime } = addCard("Yui");
    addMyDeck(artist);
    addMyDeck(anime);
    setDeckSchedule(artist, "title", "fresh");
    review(id, "fail");
    expect(getDueCounts(artist)).toEqual({ ...NONE, new: 1 });
    expect(getDueCounts(anime)).toEqual({ ...NONE, learning: 1 });
    expect(listMyDecks().decks.map((entry) => [entry.type, entry.startedToday, entry.sharedToday.length])).toEqual([
      ["anime", 1, 0],
      ["artist", 0, 0],
    ]);
  });

  it("stays out of Study all but counts for Home and the forecast", () => {
    const own = addCard("Yui", { box: 3 });
    const shared = addCard("Other", { box: 3 });
    addMyDeck(own.artist);
    addMyDeck(shared.artist);
    setDeckSchedule(own.artist, "title", "copy");
    expect(getDueCounts(ALL)).toEqual({ ...NONE, review: 1 });
    expect(myDecksDue()).toMatchObject({ decks: 2, due: 2 });
    expect(getReviewForecast()).toMatchObject({ dueNow: 2, backlog: 2 });
  });

  it("spends its daily number on its own new cards only", () => {
    const first = addCard("Yui");
    addCard("Yui");
    addMyDeck(first.artist);
    setMyDeckNewCards({ ...first.artist, criterion: "title" }, 1);
    review(first.id, "fail");
    setDeckSchedule(first.artist, "title", "fresh");
    expect(getNewCardsTodayInfo(first.artist)).toEqual({ introduced: 0, limit: 1 });
    const served = getNextDueCard(first.artist)!;
    review(served.id, "fail", keyOf(first.artist));
    expect(getNewCardsTodayInfo(first.artist)).toEqual({ introduced: 1, limit: 1 });
    expect(getDueCounts(first.artist)).toEqual({ ...NONE, learning: 1 });
    // Starting over gives the day's number back.
    setDeckSchedule(first.artist, "title", "fresh");
    expect(getNewCardsTodayInfo(first.artist).introduced).toBe(0);
  });

  it("undoes its own reviews, back to new for a card just started and to its earlier box otherwise", () => {
    const { id, artist } = addCard("Yui", { box: 2 });
    addMyDeck(artist);
    setDeckSchedule(artist, "title", "fresh");
    const own = review(id, "fail", keyOf(artist));
    // A later review on the shared schedule does not stand in the way.
    review(id, "pass");
    expect(undoRound(own)).toEqual({ undone: 1 });
    expect(getDueCounts(artist)).toEqual({ ...NONE, new: 1 });
    expect(cardRow(id).box).toBe(3);

    setDeckSchedule(artist, "title", "copy");
    const passed = review(id, "pass", keyOf(artist));
    undoRound(passed);
    expect(db.select().from(deckTrack).all()).toMatchObject([{ box: 3 }]);
  });

  it("keeps its progress while it shares or is out of My decks", () => {
    const { id, artist } = addCard("Yui");
    addMyDeck(artist);
    setDeckSchedule(artist, "title", "fresh");
    review(id, "fail", keyOf(artist));
    setDeckSchedule(artist, "title", "shared");
    expect(getDueCounts(artist)).toEqual({ ...NONE, new: 1 });
    expect(hasOwnProgress(artist, "title")).toBe(true);
    removeMyDeck({ ...artist, criterion: "title" });
    addMyDeck(artist);
    setDeckSchedule(artist, "title", "resume");
    expect(getDueCounts(artist)).toEqual({ ...NONE, learning: 1 });
  });

  it("knows when the deck is done for the day, and what to practice then", () => {
    const { id, artist } = addCard("Yui", { box: 2 });
    addMyDeck(artist);
    setDeckSchedule(artist, "title", "copy");
    review(id, "pass", keyOf(artist));
    const day = getStudyDay(artist, "title")!;
    expect(day.studied).toBe(1);
    expect(day.nextAt).toEqual(studyDayStart(new Date(), 3));
    expect(getPracticeCard(artist)).toMatchObject({ id, box: 3 });
  });

  it("leaves the shared track's stats never reviewed", () => {
    const { id, artist } = addCard("Yui");
    addMyDeck(artist);
    setDeckSchedule(artist, "title", "fresh");
    review(id, "pass", keyOf(artist));
    expect(getCollectionHealth().neverReviewed).toBe(1);
  });

  it("goes when its created deck is deleted, and refuses a deck that is not in My decks", () => {
    const { id } = addCard("Yui", { box: 3 });
    const made = createManualDeck("Mine");
    if (!("deck" in made)) throw new Error("expected a deck");
    addCardsToDeck(made.deck.id, [id]);
    const ref = { type: "created" as const, id: made.deck.id };
    expect(setDeckSchedule(ref, "title", "copy")).toBe(false);
    addMyDeck(ref);
    setDeckSchedule(ref, "title", "copy");
    expect(db.select().from(deckTrack).all()).toHaveLength(1);
    deleteManualDeck(made.deck.id);
    expect(db.select().from(deckTrack).all()).toHaveLength(0);
  });

  it("takes only the known choices", () => {
    expect(parseMyDeckChange({ schedule: "copy" })).toEqual({ schedule: "copy" });
    expect(parseMyDeckChange({ schedule: "own" })).toHaveProperty("error");
  });
});

describe("two gradings of one deck", () => {
  const tracks = () =>
    db.select({ schedule: deckTrack.schedule, criterion: deckTrack.criterion, box: deckTrack.box }).from(deckTrack).orderBy(deckTrack.criterion).all();

  /** One song at box 5 on the shared schedule, its title then at box 1 on the deck's own. */
  function titleOnItsOwn(secondGrading: "title+artist" | "artist") {
    const { id, artist } = addCard("Yui", { box: 5 });
    db.insert(cardTrack).values({ cardId: id, criterion: "artist", box: 4, nextReviewAt: new Date(0) }).run();
    addMyDeck(artist, "title");
    addMyDeck(artist, secondGrading);
    setDeckSchedule(artist, "title", "fresh");
    review(id, "fail", keyOf(artist));
    return { id, artist, schedule: keyOf(artist) };
  }

  it("keeps the part the other one is using when starting from zero", () => {
    const { artist, schedule } = titleOnItsOwn("title+artist");
    expect(partsInUse(artist, "title+artist")).toEqual(["title"]);
    // The title's progress is the other one's, so there is nothing else to go back to.
    expect(hasOwnProgress(artist, "title+artist")).toBe(false);
    setDeckSchedule(artist, "title+artist", "fresh");
    expect(tracks()).toEqual([{ schedule, criterion: "title", box: 1 }]);
  });

  it("keeps it when starting from the shared progress, and copies the rest", () => {
    const { artist, schedule } = titleOnItsOwn("title+artist");
    setDeckSchedule(artist, "title+artist", "copy");
    expect(tracks()).toEqual([
      { schedule, criterion: "artist", box: 4 },
      { schedule, criterion: "title", box: 1 },
    ]);
  });

  it("changes nothing when every part is in use", () => {
    const { artist } = titleOnItsOwn("title+artist");
    setDeckSchedule(artist, "title+artist", "copy");
    setDeckSchedule(artist, "title", "shared");
    const before = tracks();
    expect(partsInUse(artist, "title")).toEqual(["title"]);
    setDeckSchedule(artist, "title", "fresh");
    expect(tracks()).toEqual(before);
  });

  it("starts over completely once the other one shares its progress", () => {
    const { artist } = titleOnItsOwn("title+artist");
    setDeckSchedule(artist, "title", "shared");
    expect(partsInUse(artist, "title+artist")).toEqual([]);
    setDeckSchedule(artist, "title+artist", "fresh");
    expect(tracks()).toEqual([]);
  });

  it("does not count a grading with no part in common, or another deck", () => {
    const { id, artist, schedule } = titleOnItsOwn("artist");
    expect(partsInUse(artist, "artist")).toEqual([]);
    const anime = { type: "anime" as const, id: db.select().from(song).all()[0]!.animeId };
    addMyDeck(anime, "title+artist");
    expect(partsInUse(anime, "title+artist")).toEqual([]);
    setDeckSchedule(anime, "title+artist", "copy");
    setDeckSchedule(anime, "title+artist", "fresh");
    expect(tracks()).toEqual([{ schedule, criterion: "title", box: 1 }]);
    expect(cardRow(id).box).toBe(5);
  });
});
