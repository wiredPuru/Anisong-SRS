import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { card, discoverPlay } from "../db/schema.ts";
import { listDiscoverPlays, listOwnedSongs, storeDiscoverPlay } from "./discoverHistory.ts";
import { parseDiscoverSong, SONG_WAIT } from "./discoverRules.ts";
import { getOrCreateArtist, upsertAnime, upsertSong } from "./lookup.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

const song = (annSongId: number) => parseDiscoverSong({
  annSongId, animeAniListId: annSongId, themeSlot: "OP1", animeTitleRomaji: `Show ${annSongId}`, songTitle: "Song", videoUrl: "https://naedist.animemusicquiz.com/a.webm",
})!;
const ids = () => listDiscoverPlays().map((played) => played.annSongId);

beforeEach(() => { db.delete(discoverPlay).run(); });

describe("Discover's history", () => {
  it("lists plays oldest first and moves a song heard again to the end", () => {
    for (const id of [1, 2, 3, 1]) storeDiscoverPlay(song(id));
    expect(ids()).toEqual([2, 3, 1]);
    expect(listDiscoverPlays()[0]).toEqual(song(2));
  });

  it("keeps the newest songs, counted by songs rather than plays", () => {
    for (let n = 0; n < 20; n++) storeDiscoverPlay(song(1));
    for (let id = 2; id <= SONG_WAIT + 1; id++) storeDiscoverPlay(song(id));
    expect(ids()).toHaveLength(SONG_WAIT);
    expect(ids()[0]).toBe(2);
  });

  it("owns only songs with a card, a suspended one included", () => {
    const animeRow = upsertAnime({ aniListId: 7, animethemesId: null, titleRomaji: "Show", titleEnglish: null, titleNative: null });
    const artistId = getOrCreateArtist("Singer").id;
    const add = (title: string, themeSlot: string) => upsertSong({ animeId: animeRow.id, artistId, title, themeSlot, animethemesThemeId: null }).id;
    db.insert(card).values({ songId: add("Kept", "OP1"), animethemesAudioUrl: "https://a/x.ogg", suspended: true }).run();
    add("No card", "OP2");
    expect(listOwnedSongs().map((owned) => owned.title)).toEqual(["Kept"]);
  });
});
