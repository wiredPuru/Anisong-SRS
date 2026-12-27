import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { anime, artist, card, partySetList, song } from "../db/schema.ts";
import type { AnisongSongResult } from "../lib/anisongdb.ts";
import { addSetSong, createSetList, createSetListFromVideo, deleteSetList, getSetList, listSetLists, orderSetSongs, rememberSetSongs, removeSetSong, renameSetList, setListEntries, setSongCatalogId, skipMissingSong } from "./partySetLists.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const connection = new Database(":memory:");
  connection.pragma("foreign_keys = ON");
  const db = drizzle(connection);
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

const found = (n: number): AnisongSongResult =>
  ({ annSongId: n, themeSlot: `OP${n}`, songTitle: `Song ${n}`, artistName: null, animeTitleRomaji: "Show", animeAniListId: 77, videoUrl: "https://x/v.webm", audioUrl: null }) as AnisongSongResult;

function list(name = "Mix"): number {
  const made = createSetList(name);
  if ("error" in made) throw new Error(made.error);
  return made.id;
}
function add(id: number, n: number): number {
  rememberSetSongs([found(n)]);
  const made = addSetSong(id, { annSongId: n });
  if ("error" in made) throw new Error(made.error);
  return made.id;
}
function libraryCard(): number {
  const show = db.insert(anime).values({ aniListId: 77, titleEnglish: "Show EN", titleRomaji: "Show", titleNative: "Show" }).returning().get();
  const by = db.insert(artist).values({ name: "Band" }).returning().get();
  const theme = db.insert(song).values({ animeId: show.id, artistId: by.id, title: "Song 1", themeSlot: "OP1" }).returning().get();
  return db.insert(card).values({ songId: theme.id, animethemesVideoUrl: "https://x/c.webm" }).returning().get().id;
}
const titles = (id: number) => getSetList(id)!.songs.map((entry) => entry.songTitle);

afterEach(() => {
  for (const table of [partySetList, card, song, artist, anime]) db.delete(table).run();
});

describe("set lists", () => {
  it("keeps songs in the order they were added, then in the order they are put in", () => {
    const id = list();
    const [a, b, c] = [add(id, 1), add(id, 2), add(id, 3)];
    expect(titles(id)).toEqual(["Song 1", "Song 2", "Song 3"]);
    expect(orderSetSongs(id, [c, a, b])).toEqual({ ok: true });
    expect(titles(id)).toEqual(["Song 3", "Song 1", "Song 2"]);
    removeSetSong(id, a!);
    add(id, 4);
    expect(titles(id)).toEqual(["Song 3", "Song 2", "Song 4"]);
    expect(listSetLists()).toEqual([{ id, name: "Mix", songCount: 3 }]);
  });

  it("refuses an order that misses, repeats or invents a song", () => {
    const id = list();
    const [a, b] = [add(id, 1), add(id, 2)];
    for (const order of [[a], [a, a], [a, 999], "x", [a, b, 999]]) expect(orderSetSongs(id, order)).toMatchObject({ status: 409 });
    expect(titles(id)).toEqual(["Song 1", "Song 2"]);
  });

  it("holds a song once, whether it came from the library or not", () => {
    const id = list();
    const cardId = libraryCard();
    expect(addSetSong(id, { cardId })).toHaveProperty("id");
    expect(addSetSong(id, { cardId })).toMatchObject({ status: 409 });
    rememberSetSongs([found(1)]);
    expect(addSetSong(id, { annSongId: 1 })).toMatchObject({ status: 409 });
    expect(getSetList(id)!.songs[0]).toMatchObject({ animeTitle: "Show EN", inLibrary: true });
  });

  it("keeps a song playable after its card is deleted", () => {
    const id = list();
    addSetSong(id, { cardId: libraryCard() });
    db.delete(card).run();
    const entry = setListEntries(id)[0]!;
    expect(entry).toMatchObject({ cardId: null, song: { songTitle: "Song 1", videoUrl: "https://x/c.webm" } });
    expect(setSongCatalogId(entry)).toBe(5_000_000_000 + entry.id);
    expect(getSetList(id)!.songs[0]).toMatchObject({ songTitle: "Song 1", inLibrary: false });
  });

  it("only removes and orders a list's own songs, and takes its songs with it", () => {
    const [one, two] = [list("One"), list("Two")];
    const mine = add(one, 1);
    expect(removeSetSong(two, mine)).toBe(false);
    expect(orderSetSongs(two, [mine])).toMatchObject({ status: 409 });
    expect(deleteSetList(one)).toBe(true);
    expect(setListEntries(one)).toEqual([]);
  });

  it("checks names and unknown songs", () => {
    const id = list("Mix");
    expect(createSetList("  ")).toMatchObject({ status: 400 });
    expect(createSetList("x".repeat(61))).toMatchObject({ status: 400 });
    expect(createSetList(" mix ")).toMatchObject({ status: 409 });
    expect(renameSetList(id, "MIX")).toEqual({ id });
    expect(renameSetList(9999, "Gone")).toMatchObject({ status: 404 });
    expect(addSetSong(id, { annSongId: 424242 })).toMatchObject({ status: 404 });
    expect(addSetSong(id, {})).toMatchObject({ status: 404 });
    rememberSetSongs([found(1)]);
    expect(addSetSong(9999, { annSongId: 1 })).toMatchObject({ status: 404 });
  });

  it("puts a song looked up for a video where the video had it, in whatever order they are filled in", () => {
    const lost = (songTitle: string) => ({ animeTitle: "Show", themeSlot: "OP1", songTitle, artistName: null });
    rememberSetSongs([2, 5, 1, 3, 4, 6].map(found));
    const made = createSetListFromVideo("Quiz", [lost("a"), { annSongId: 2 }, lost("b"), lost("c"), { annSongId: 5 }, { annSongId: 5 }, lost("d")]);
    expect(made).toMatchObject({ name: "Quiz", found: 2, missing: 4 });
    const { id } = made;
    expect(getSetList(id)!.missing.map((entry) => entry.number)).toEqual([1, 3, 4, 7]);
    addSetSong(id, { annSongId: 4, missing: 4 });
    addSetSong(id, { annSongId: 3, missing: 3 });
    addSetSong(id, { annSongId: 1, missing: 1 });
    expect(titles(id)).toEqual(["Song 1", "Song 2", "Song 3", "Song 4", "Song 5"]);
    removeSetSong(id, getSetList(id)!.songs[4]!.id);
    addSetSong(id, { annSongId: 6, missing: 7 });
    expect(titles(id)).toEqual(["Song 1", "Song 2", "Song 3", "Song 4", "Song 6"]);
    expect(getSetList(id)!.missing).toEqual([]);
  });

  it("skips a missing song, and names a video's list so it is free and fits", () => {
    const answer = [{ animeTitle: "Show", themeSlot: null, songTitle: null, artistName: null }];
    const { id } = createSetListFromVideo("y".repeat(80), answer);
    skipMissingSong(id, 1);
    expect(getSetList(id)).toMatchObject({ name: "y".repeat(60), missing: [] });
    expect(createSetListFromVideo("y".repeat(80), answer).name).toBe(`${"y".repeat(58)} 2`);
  });
});
