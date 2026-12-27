import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { anime, artist, card, partySetList, song } from "../db/schema.ts";
import { searchSongs, searchSongsByAnime, type AnisongSongResult } from "../lib/anisongdb.ts";
import { ProviderUnavailableError } from "../lib/graphql.ts";
import { readVideoAnswers } from "../lib/videoAnswerReader.ts";
import { getSetList } from "./partySetLists.ts";
import { dropPartyVideoRead, listPartyVideoReads, startPartyVideoRead } from "./partyVideoReads.ts";
import { removePartyVideo } from "./partyVideos.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});
vi.mock("../lib/videoAnswerReader.ts", () => ({ readVideoAnswers: vi.fn() }));
vi.mock("../lib/anisongdb.ts", () => ({ searchSongs: vi.fn(), searchSongsByAnime: vi.fn() }));

const home = mkdtempSync(join(tmpdir(), "gaq-reads-"));
vi.stubEnv("GAQ_SRS_DATA_DIR", home);
const ID = "abcdefghijk";
const folder = join(home, "party-videos");
function saveVideo(duration = 300) {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${ID}.mp4`), "x");
  writeFileSync(join(folder, `${ID}.json`), JSON.stringify({ title: "Quiz", channel: "C", duration, addedAt: 1 }));
}
const elsewhere = { annSongId: 9, themeSlot: "OP2", songTitle: "Polly Jean", artistName: "Nai Br.XX & Celeina Ann", animeTitleRomaji: "Carole & Tuesday", animeAniListId: 5, videoUrl: "https://x/v.webm", audioUrl: null } as AnisongSongResult;
const answers = [
  { anime: "NARUTO", type: "OP" as const, number: 3, song: "Blue Bird", artist: "Ikimono-gakari" },
  { anime: "CAROLE & TUESDAY", type: "OP" as const, number: 2, song: "Polly Jean", artist: "Nai Br XX & Celeina Ann" },
  { anime: "Nothing Known", type: null, number: null, song: null, artist: null },
];
const state = () => listPartyVideoReads()[0]!;

beforeEach(() => {
  dropPartyVideoRead(ID);
  removePartyVideo(ID);
  for (const table of [partySetList, card, song, artist, anime]) db.delete(table).run();
  vi.mocked(readVideoAnswers).mockReset().mockResolvedValue(answers);
  vi.mocked(searchSongs).mockReset().mockResolvedValue([elsewhere]);
  vi.mocked(searchSongsByAnime).mockReset().mockResolvedValue([]);
  saveVideo();
});
afterAll(() => rmSync(home, { recursive: true, force: true }));

function ownCard() {
  const show = db.insert(anime).values({ aniListId: 1, titleEnglish: "Naruto", titleRomaji: "NARUTO", titleNative: "ナルト" }).returning().get();
  const by = db.insert(artist).values({ name: "Ikimono-gakari" }).returning().get();
  const theme = db.insert(song).values({ animeId: show.id, artistId: by.id, title: "Blue Bird", themeSlot: "OP3" }).returning().get();
  db.insert(card).values({ songId: theme.id, animethemesVideoUrl: "https://x/c.webm" }).run();
}

it("makes a list of library songs, songs from elsewhere, and the ones to look up", async () => {
  ownCard();
  expect(startPartyVideoRead(ID)).toEqual({ started: true });
  await vi.waitFor(() => expect(state().result).toMatchObject({ name: "Quiz", found: 2, missing: 1 }));
  const list = getSetList(state().result!.setListId)!;
  expect(list.songs.map((entry) => [entry.songTitle, entry.inLibrary])).toEqual([["Blue Bird", true], ["Polly Jean", false]]);
  expect(list.missing).toMatchObject([{ number: 3, after: list.songs[1]!.id, animeTitle: "Nothing Known" }]);
  // An exact library match needs no search.
  expect(searchSongs).toHaveBeenCalledTimes(1);
});

it("reads a video once, however often a list is made from it", async () => {
  startPartyVideoRead(ID);
  await vi.waitFor(() => expect(state().result).not.toBeNull());
  startPartyVideoRead(ID);
  await vi.waitFor(() => expect(state().result?.name).toBe("Quiz 2"));
  expect(readVideoAnswers).toHaveBeenCalledTimes(1);
});

it("says why it stopped, and makes no list", async () => {
  vi.mocked(readVideoAnswers).mockResolvedValue([]);
  startPartyVideoRead(ID);
  await vi.waitFor(() => expect(state().error).toMatch(/No answers were found/));
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  try {
    vi.mocked(readVideoAnswers).mockResolvedValue(answers);
    vi.mocked(searchSongs).mockRejectedValue(new ProviderUnavailableError("AnisongDB"));
    startPartyVideoRead(ID);
    await vi.waitFor(() => expect(state().error).toMatch(/AnisongDB is temporarily/), { timeout: 5000 });
  } finally {
    vi.useRealTimers();
  }
  expect(db.select().from(partySetList).all()).toEqual([]);
});

it("stops when asked, and refuses what it cannot read", async () => {
  let finish = (_: typeof answers) => {};
  vi.mocked(readVideoAnswers).mockReturnValue(new Promise((resolve) => (finish = resolve)));
  startPartyVideoRead(ID);
  expect(dropPartyVideoRead(ID)).toBe(true);
  finish(answers);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(listPartyVideoReads()).toEqual([]);
  expect(db.select().from(partySetList).all()).toEqual([]);
  expect(startPartyVideoRead("zzzzzzzzzzz")).toMatchObject({ status: 404 });
  saveVideo(3 * 60 * 60);
  expect(startPartyVideoRead(ID)).toMatchObject({ status: 400 });
});
