import { describe, expect, it, vi } from "vitest";
import { DISCOVER_BATCH, pickDiscoverSongs, type DiscoverDeps, type DiscoverInput } from "./discover.ts";
import { parseDiscoverSong, type DiscoverSong } from "./discoverRules.ts";
import type { CatalogPickRequest, TieredSong } from "./partyCatalogPicker.ts";

vi.mock("../db/client.ts", () => ({ db: {} }));

const catalog = (annSongId: number, change: Partial<TieredSong> = {}): TieredSong => ({
  annSongId, songType: "Opening 1", songTitle: `Song ${annSongId}`, artistName: `Artist ${annSongId}`, animeEnglish: `Show ${annSongId}`,
  animeRomaji: `Show ${annSongId}`, animeVintage: null, aniListId: annSongId, guessRate: 40, videoUrl: "https://naedist.animemusicquiz.com/a.webm", audioUrl: null, ...change,
});
const played = (annSongId: number): DiscoverSong => parseDiscoverSong({
  annSongId, animeAniListId: annSongId, themeSlot: "OP1", animeTitleRomaji: `Show ${annSongId}`, songTitle: `Song ${annSongId}`, videoUrl: "https://naedist.animemusicquiz.com/a.webm",
})!;
const input = (change: Partial<DiscoverInput> = {}): DiscoverInput => ({ difficulties: null, upcoming: [], plays: [], owned: [], dismissed: [], includeInserts: false, ...change });

// Gives songs in order, as the real picker would after its own checks.
function setup(songs: TieredSong[], series: Record<number, number> = {}) {
  const requests: CatalogPickRequest[] = [];
  const known = new Set<number>();
  const deps: DiscoverDeps = {
    pick: async (request) => {
      requests.push(request);
      const open = songs.filter((song) => !request.queued.has(song.annSongId) && !request.skip!(song));
      return { songs: open.slice(0, request.count), noMatch: false, usedRanking: true, usedShowPool: false, matching: null, usedUp: false, triedTiers: [], dryTiers: [] };
    },
    seriesOf: (id) => (known.has(id) ? (series[id] ?? id) : id),
    loadSeries: async (ids) => { ids.forEach((id) => known.add(id)); },
  };
  return { deps, requests, known };
}
const ids = (songs: DiscoverSong[]) => songs.map((song) => song.annSongId);

describe("pickDiscoverSongs", () => {
  it("leaves out songs with a card, with no show, and with no clip", async () => {
    const { deps } = setup([catalog(1), catalog(2, { aniListId: null }), catalog(3, { videoUrl: null }), catalog(4)]);
    const songs = await pickDiscoverSongs(input({ owned: [{ aniListId: 1, title: "song 1", titleNative: null, artistName: "Someone", themeSlot: "ED3" }] }), deps);
    expect(ids(songs)).toEqual([4]);
  });

  it("never picks a song marked Not interested, in another show either", async () => {
    const unwanted = { ...played(1), artistName: "Artist 1" };
    const { deps } = setup([catalog(1), catalog(2, { songTitle: "song 1", artistName: "Artist 1" }), catalog(3)]);
    expect(ids(await pickDiscoverSongs(input({ dismissed: [unwanted] }), deps))).toEqual([3]);
    expect(ids(await pickDiscoverSongs(input(), deps))).toEqual([1, 2, 3]);
  });

  it("leaves out songs heard lately and songs already waiting", async () => {
    const { deps } = setup([1, 2, 3].map((id) => catalog(id)));
    expect(ids(await pickDiscoverSongs(input({ plays: [played(1)], upcoming: [played(2)] }), deps))).toEqual([3]);
  });

  it("fills a batch and passes the mix on", async () => {
    const { deps, requests } = setup([1, 2, 3, 4, 5, 6, 7].map((id) => catalog(id, { tier: "hard" })));
    const songs = await pickDiscoverSongs(input({ difficulties: { hard: 50 } }), deps);
    expect(songs).toHaveLength(DISCOVER_BATCH);
    expect(songs[0]).toMatchObject({ tier: "hard", themeSlot: "OP1", resultKey: "adb:1" });
    expect(requests[0]!.difficulties).toEqual({ hard: 50 });
  });

  it("names an insert by its own id", async () => {
    const { deps, requests } = setup([catalog(9, { songType: "Insert Song" })]);
    expect((await pickDiscoverSongs(input({ includeInserts: true }), deps))[0]!.themeSlot).toBe("IN-9");
    expect(requests[0]!.options.song_types ?? ["insert"]).toContain("insert");
  });

  it("gives back a second season of something heard, once that is known", async () => {
    // The picker avoids a series it knows, so a given-back song does not return.
    const { deps, known } = setup([], { 1: 100, 2: 100 });
    known.add(1);
    const songs = [catalog(2), catalog(3)];
    const pick: DiscoverDeps["pick"] = async (request) => {
      const heard = new Set(request.heard!.map((song) => song.series));
      const open = songs.filter((song) => !request.queued.has(song.annSongId) && !heard.has(deps.seriesOf(song.aniListId!)));
      return { songs: open.slice(0, request.count), noMatch: false, usedRanking: true, usedShowPool: false, matching: null, usedUp: false, triedTiers: [], dryTiers: [] };
    };
    expect(ids(await pickDiscoverSongs(input({ plays: [played(1)] }), { ...deps, pick }))).toEqual([3]);
  });

  it("plays another season when there is nothing else", async () => {
    const { deps, known } = setup([catalog(2)], { 1: 100, 2: 100 });
    known.add(1);
    expect(ids(await pickDiscoverSongs(input({ plays: [played(1)] }), deps))).toEqual([2]);
  });

  it("shortens the rest once every song was heard, and reports nothing only when that finds none", async () => {
    const plays = Array.from({ length: 60 }, (_, at) => played(at + 1));
    const { deps } = setup(plays.map((song) => catalog(song.annSongId)));
    expect(ids(await pickDiscoverSongs(input({ plays }), deps))).toEqual([1, 2, 3, 4, 5]);
    expect(await pickDiscoverSongs(input({ plays: plays.slice(0, 5) }), setup(plays.slice(0, 5).map((song) => catalog(song.annSongId))).deps)).toEqual([]);
  });
});
