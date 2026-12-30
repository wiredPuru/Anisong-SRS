import { afterEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { anime, card, cardTrack, deck, deckCard, myDeck, reviewLog, song } from "../db/schema.ts";
import { getDueCardCount, getDueCounts, getNewCardsTodayInfo, getNextDueCard, getWithheldNewCount } from "./cards.ts";
import type { GradingCriterion } from "./gradingCriterion.ts";
import { getOrCreateArtist, upsertAnime, upsertSong } from "./lookup.ts";
import { drawNewCards } from "./newCards.ts";
import { listMyDecks } from "./myDecks.ts";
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
const DAY_MS = 86_400_000;
let nextAniListId = 1;

function addCards(total: number, values: Partial<typeof card.$inferInsert> = {}): number[] {
  return Array.from({ length: total }, () => {
    const aniListId = nextAniListId++;
    const animeRow = upsertAnime({ aniListId, animethemesId: null, titleRomaji: `A${aniListId}`, titleEnglish: null, titleNative: null });
    const songRow = upsertSong({ animeId: animeRow.id, artistId: getOrCreateArtist("Artist").id, title: "S", themeSlot: "OP1", animethemesThemeId: null });
    return db.insert(card).values({ songId: songRow.id, animethemesAudioUrl: "https://a/x.ogg", nextReviewAt: new Date(0), ...values }).returning().get().id;
  });
}

function addDeck(name: string, newCardsPerDay: number, cardIds: number[], gradingCriterion: GradingCriterion = "title") {
  const id = db.insert(deck).values({ name }).returning().get().id;
  db.insert(myDeck).values({ type: "created", refId: id, gradingCriterion, newCardsPerDay }).run();
  if (cardIds.length > 0) db.insert(deckCard).values(cardIds.map((cardId) => ({ deckId: id, cardId }))).run();
  return { type: "created" as const, id };
}

afterEach(() => {
  for (const table of [myDeck, reviewLog, cardTrack, deckCard, deck, card, song, anime]) db.delete(table).run();
});

describe("new cards per deck", () => {
  it("keeps cards out of Study until a deck adds them", () => {
    addCards(2);
    addDeck("No number", 0, addCards(3));
    expect(getDueCardCount(ALL)).toBe(0);
    expect(getNextDueCard(ALL)).toBeUndefined();
    expect(getWithheldNewCount(ALL)).toBe(3);
  });

  it("adds each deck's own number to a library-wide session", () => {
    const a = addCards(5);
    const b = addCards(5);
    addCards(4);
    addDeck("A", 2, a);
    addDeck("B", 3, b);
    expect(getDueCounts(ALL)).toEqual({ new: 5, learning: 0, review: 0 });
    expect(getNewCardsTodayInfo(ALL)).toEqual({ introduced: 0, limit: 5 });
    expect(getWithheldNewCount(ALL)).toBe(5);
  });

  it("uses only the opened deck's number", () => {
    const shared = addCards(6);
    addDeck("Big", 6, shared);
    const small = addDeck("Small", 1, shared);
    const off = addDeck("Off", 0, shared);
    expect(getDueCardCount(small)).toBe(1);
    expect(getDueCardCount(off)).toBe(0);
    expect(getWithheldNewCount(off)).toBe(6);
  });

  it("spends the number as cards are reviewed, and renews it the next day", () => {
    const scope = addDeck("A", 2, addCards(5));
    const first = getNextDueCard(scope)!.id;
    recordReview(first, "pass");
    expect(getNewCardsTodayInfo(scope)).toEqual({ introduced: 1, limit: 2 });
    // The card just started is still being learned, beside the one new card left.
    expect(getDueCounts(scope)).toEqual({ new: 1, learning: 1, review: 0 });

    db.update(reviewLog).set({ reviewedAt: new Date(Date.now() - 2 * DAY_MS) }).run();
    expect(getDueCounts(scope).new).toBe(2);
  });

  it("always brings back cards in progress, even with the stats history cleared", () => {
    const started = [...addCards(2, { box: 3 }), ...addCards(1, { streak: 1 })];
    const scope = addDeck("A", 1, [...started, ...addCards(4)]);
    expect(getDueCounts(scope)).toEqual({ new: 1, learning: 1, review: 2 });
    recordReview(started[0]!, "pass");
    expect(getNewCardsTodayInfo(scope).introduced).toBe(0);
  });

  it("fills the number only with cards that can be served", () => {
    const ids = addCards(4);
    const scope = addDeck("A", 2, ids);
    for (const id of ids.slice(0, 2)) db.update(card).set({ suspended: true }).where(eq(card.id, id)).run();
    expect(getDueCardCount(scope)).toBe(2);
  });

  it("goes past the number on request, without pulling in cards outside those decks", () => {
    addDeck("A", 1, addCards(3));
    addCards(5);
    expect(getDueCardCount(ALL, true)).toBe(3);
  });

  it("paces a deck graded on something else on its own track only", () => {
    const scope = addDeck("Songs", 2, addCards(5), "song");
    expect(getDueCardCount(ALL)).toBe(0);
    expect(getDueCardCount(scope, false, "song")).toBe(2);
  });
});

describe("drawNewCards", () => {
  const candidates = [1, 2, 3].flatMap((cardId) => [{ deckId: 1, cardId }, { deckId: 2, cardId }]);

  it("takes what is left of each deck's number, in rank order", () => {
    const decks = [{ id: 1, newCardsPerDay: 3 }, { id: 2, newCardsPerDay: 1 }];
    expect(drawNewCards(decks, new Map([[1, 1]]), candidates, (id) => -id).map(({ deckId, cardId }) => [deckId, cardId])).toEqual([[1, 3], [1, 2], [2, 3]]);
  });

  it("takes nothing from a deck that is past its number", () => {
    expect(drawNewCards([{ id: 1, newCardsPerDay: 1 }], new Map([[1, 4]]), candidates, (id) => id)).toEqual([]);
  });
});

describe("songs started today that other decks share", () => {
  it("names the other deck and accounts for the new cards that are gone", () => {
    const [both, , onlyMine] = addCards(3);
    addDeck("Other", 5, [both!]);
    addDeck("Mine", 2, [both!, onlyMine!]);
    addDeck("Artists", 2, [both!], "artist");
    recordReview(both!, "pass", "title");
    const byLabel = Object.fromEntries(listMyDecks().decks.map((entry) => [entry.label, entry]));

    expect(byLabel.Mine!.due.new + byLabel.Mine!.startedToday).toBe(2);
    expect(byLabel.Mine!.sharedToday).toMatchObject([{ cardId: both, songTitle: "S", themeSlot: "OP1", parts: ["title"], alsoIn: [{ label: "Other", criterion: "title" }] }]);
    expect(byLabel.Artists).toMatchObject({ startedToday: 0, sharedToday: [] });

    recordReview(onlyMine!, "pass", "title");
    const mine = listMyDecks().decks.find((entry) => entry.label === "Mine")!;
    expect([mine.startedToday, mine.sharedToday.length]).toEqual([2, 1]);
  });
});
