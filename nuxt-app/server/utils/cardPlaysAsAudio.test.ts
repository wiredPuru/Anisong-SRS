import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { anime, artist, card, song } from "../db/schema.ts";
import { parsePlaysAsAudioBody, setCardsPlayAsAudio } from "./cardPlaysAsAudio.ts";
import { getCardsByIds } from "./cards.ts";
import { getOrCreateArtist, upsertAnime, upsertSong } from "./lookup.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

let ids: [number, number];

function addCard(title: string, aniListId: number): number {
  const animeRow = upsertAnime({
    aniListId, animethemesId: null, titleRomaji: title, titleEnglish: null, titleNative: null,
    details: { year: 2005, season: null, format: "TV", averageScore: 70, genres: [], tags: [] },
  });
  const songRow = upsertSong({ animeId: animeRow.id, artistId: getOrCreateArtist("Artist").id, title, themeSlot: "OP1", animethemesThemeId: null });
  return db.insert(card).values({ songId: songRow.id, animethemesVideoUrl: "https://v.animethemes.moe/x.webm", box: 3, streak: 2 }).returning().get().id;
}

beforeEach(() => {
  ids = [addCard("alpha", 1), addCard("beta", 2)];
});

afterEach(() => {
  db.delete(card).run(); db.delete(song).run(); db.delete(anime).run(); db.delete(artist).run();
});

describe("setCardsPlayAsAudio", () => {
  it("marks only the given card, leaves its progress alone, and can be taken back", () => {
    expect(getCardsByIds(ids).map((c) => c.playsAsAudio)).toEqual([false, false]);
    expect(setCardsPlayAsAudio([ids[0]], true)).toEqual({ updated: 1, notFound: [] });
    expect(getCardsByIds([ids[0]])[0]).toMatchObject({ playsAsAudio: true, audioFirst: false, box: 3, streak: 2 });
    expect(getCardsByIds([ids[1]])[0]).toMatchObject({ playsAsAudio: false });
    setCardsPlayAsAudio([ids[0]], false);
    expect(getCardsByIds([ids[0]])[0]).toMatchObject({ playsAsAudio: false });
  });

  it("reports ids that are not cards", () => {
    expect(setCardsPlayAsAudio([ids[0], 9999], true)).toEqual({ updated: 1, notFound: [9999] });
  });
});

describe("parsePlaysAsAudioBody", () => {
  it("accepts ids with a true or false value", () => {
    expect(parsePlaysAsAudioBody({ ids: [3], playsAsAudio: false })).toEqual({ ids: [3], playsAsAudio: false });
  });

  it.each([null, {}, { ids: [1] }, { ids: [1], playsAsAudio: "yes" }, { ids: [], playsAsAudio: true }, { ids: [0], playsAsAudio: true }])(
    "refuses %j", (body) => {
      expect(parsePlaysAsAudioBody(body)).toHaveProperty("error");
    });
});
