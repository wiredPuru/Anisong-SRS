import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AnisongUnknownLabelsError,
  fetchArtistCatalog,
  fetchRandomSongs,
  fetchSongsByMalIds,
  fetchThemesByMalId,
  parseUnknownLabels,
  relevance,
  rememberThemes,
  searchArtists,
  searchSongs,
  searchSongsByAnime,
  toThemeSlot,
} from "./anisongdb.ts";
import { apiResponseCache } from "../utils/apiCache.ts";

const HOST = "https://naedist.animemusicquiz.com";

const entry = (overrides: Record<string, unknown> = {}) => ({
  annSongId: 25,
  songType: "Opening 1",
  songName: "Tank!",
  songArtist: "Seatbelts",
  isDub: false,
  isRebroadcast: false,
  linked_ids: { myanimelist: 1, anilist: 1 },
  HQ: "byvisp.webm",
  MQ: "t0nxjm.webm",
  audio: "qi299l.mp3",
  ...overrides,
});

const fetch = vi.fn();
beforeEach(() => { fetch.mockReset(); vi.stubGlobal("fetch", fetch); });
afterEach(() => vi.unstubAllGlobals());

const respond = (entries: unknown[]) => fetch.mockResolvedValue(Response.json(entries));
const themes = () => fetchThemesByMalId(1, 1);

describe("AnisongDB theme slots", () => {
  it.each([
    ["Opening 1", "OP1"],
    ["Ending 12", "ED12"],
    [" Ending 2 ", "ED2"],
    ["Insert Song", null],
    ["Opening", null],
    ["Opening one", null],
    [null, null],
  ])("maps %s to %s", (songType, expected) => {
    expect(toThemeSlot(songType)).toBe(expected);
  });
});

describe("AnisongDB theme resolution", () => {
  it("maps a broadcast theme onto the app's shape", async () => {
    respond([entry()]);
    expect(await themes()).toEqual([{
      themeSlot: "OP1",
      songTitle: "Tank!",
      artistName: "Seatbelts",
      videoUrl: `${HOST}/byvisp.webm`,
      audioUrl: `${HOST}/qi299l.mp3`,
    }]);
    const body = JSON.parse(fetch.mock.calls[0]![1].body);
    expect(body).toEqual({ mal_ids: [1], ignore_duplicate: true });
  });

  it("falls back to MQ when HQ is missing, and drops an entry with no media at all", async () => {
    respond([entry({ HQ: null }), entry({ songType: "Ending 1", HQ: null, MQ: null, audio: null })]);
    expect(await themes()).toEqual([expect.objectContaining({ themeSlot: "OP1", videoUrl: `${HOST}/t0nxjm.webm` })]);
  });

  it("leaves videoUrl null when only audio exists", async () => {
    respond([entry({ HQ: null, MQ: null })]);
    expect(await themes()).toEqual([expect.objectContaining({ videoUrl: null, audioUrl: `${HOST}/qi299l.mp3` })]);
  });

  it.each([
    ["a dub", { isDub: true }],
    ["an insert song", { songType: "Insert Song" }],
    ["a different anime's MAL id", { linked_ids: { myanimelist: 2, anilist: 1 } }],
    ["a different anime's AniList id", { linked_ids: { myanimelist: 1, anilist: 2 } }],
    ["a missing AniList mapping", { linked_ids: { myanimelist: 1 } }],
    ["an unusable linked_ids", { linked_ids: null }],
  ])("skips %s", async (_label, overrides) => {
    respond([entry(overrides)]);
    expect(await themes()).toEqual([]);
  });

  it.each([
    ["a path traversal", "../../etc/passwd"],
    ["a host hop", "//evil.test/x.webm"],
    ["an absolute URL", "https://evil.test/x.webm"],
    ["a non-string", 12],
  ])("refuses to build a media URL from %s", async (_label, HQ) => {
    respond([entry({ HQ, MQ: null })]);
    expect(await themes()).toEqual([expect.objectContaining({ videoUrl: null })]);
  });

  it("keeps the richest entry when two map to the same slot", async () => {
    respond([entry({ annSongId: 10, HQ: null, MQ: null }), entry({ annSongId: 99, HQ: "best.webm" })]);
    expect(await themes()).toEqual([expect.objectContaining({ videoUrl: `${HOST}/best.webm` })]);
  });

  it("prefers a broadcast copy over an equally sourced rebroadcast", async () => {
    respond([entry({ annSongId: 10, isRebroadcast: true, HQ: "rerun.webm" }), entry({ annSongId: 99, HQ: "original.webm" })]);
    expect(await themes()).toEqual([expect.objectContaining({ videoUrl: `${HOST}/original.webm` })]);
  });

  it("breaks a tie on the lowest annSongId, not on string order", async () => {
    respond([entry({ annSongId: 9, HQ: "later.webm" }), entry({ annSongId: 10, HQ: "earlier.webm" })]);
    expect(await themes()).toEqual([expect.objectContaining({ videoUrl: `${HOST}/later.webm` })]);
  });

  it("returns an empty list for an anime AnisongDB does not have", async () => {
    respond([]);
    expect(await themes()).toEqual([]);
  });

  it.each([403, 429, 500, 503])("treats HTTP %i as unavailable", async (status) => {
    fetch.mockResolvedValue(new Response("", { status }));
    await expect(themes()).rejects.toMatchObject({ statusCode: 503 });
  });

  it("carries a Retry-After through a 429", async () => {
    fetch.mockResolvedValue(new Response("", { status: 429, headers: { "retry-after": "120" } }));
    await expect(themes()).rejects.toMatchObject({ retryAfterMs: 120_000 });
  });

  it.each([
    ["a network failure", () => fetch.mockRejectedValue(new Error("boom"))],
    ["unparseable JSON", () => fetch.mockResolvedValue(new Response("not json"))],
    ["a non-array body", () => fetch.mockResolvedValue(Response.json({ detail: "nope" }))],
  ])("treats %s as unavailable", async (_label, arrange) => {
    arrange();
    await expect(themes()).rejects.toMatchObject({ statusCode: 503 });
  });

  it("treats a rejected request as a request error, not an outage", async () => {
    fetch.mockResolvedValue(new Response("", { status: 422 }));
    await expect(themes()).rejects.not.toMatchObject({ statusCode: 503 });
  });

  it.each([0, -1, 1.5])("rejects %s as an anime id", async (id) => {
    await expect(fetchThemesByMalId(id, 1)).rejects.toThrow("positive integer");
    await expect(fetchThemesByMalId(1, id)).rejects.toThrow("positive integer");
  });
});

const songEntry = (overrides: Record<string, unknown> = {}) => ({
  ...entry(),
  annSongId: 500,
  songName: "Gurenge",
  songArtist: "LiSA",
  animeENName: "Demon Slayer: Kimetsu no Yaiba",
  animeJPName: "Kimetsu no Yaiba",
  ...overrides,
});

describe("AnisongDB song search", () => {
  it("maps a match onto the app's shape and asks only for openings and endings", async () => {
    respond([songEntry()]);
    expect(await searchSongs("Gurenge")).toEqual([{
      annSongId: 500,
      themeSlot: "OP1",
      songTitle: "Gurenge",
      artistName: "LiSA",
      animeAniListId: 1,
      animeTitleRomaji: "Kimetsu no Yaiba",
      videoUrl: `${HOST}/byvisp.webm`,
      audioUrl: `${HOST}/qi299l.mp3`,
    }]);
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({
      song_name_search_filter: { search: "Gurenge", partial_match: true },
      filters: { song_types: ["opening", "ending"] },
      ignore_duplicate: true,
    });
    expect(fetch.mock.calls[0]![0]).toBe("https://anisongdb.com/api/search_request");
  });

  it("ranks exact, then prefix, then substring, then everything else", async () => {
    respond([
      songEntry({ annSongId: 1, songName: "Not Related", linked_ids: { anilist: 11 } }),
      songEntry({ annSongId: 2, songName: "My Love Song", linked_ids: { anilist: 12 } }),
      songEntry({ annSongId: 3, songName: "Love Story", linked_ids: { anilist: 13 } }),
      songEntry({ annSongId: 4, songName: "Love", linked_ids: { anilist: 14 } }),
    ]);
    expect((await searchSongs("love")).map((r) => r.songTitle))
      .toEqual(["Love", "Love Story", "My Love Song", "Not Related"]);
  });

  it("breaks a relevance tie on the lowest annSongId", async () => {
    respond([
      songEntry({ annSongId: 90, songName: "Love", linked_ids: { anilist: 11 } }),
      songEntry({ annSongId: 20, songName: "Love", linked_ids: { anilist: 12 } }),
    ]);
    expect((await searchSongs("love")).map((r) => r.annSongId)).toEqual([20, 90]);
  });

  it("ignores punctuation, case and accents when ranking", async () => {
    respond([songEntry({ songName: "Déjà Vu" })]);
    expect(await searchSongs("deja-vu")).toEqual([expect.objectContaining({ songTitle: "Déjà Vu" })]);
    expect(relevance("Déjà Vu", "deja-vu")).toBe(0);
  });

  it("caps a broad query at ten results", async () => {
    respond(Array.from({ length: 40 }, (_, i) => songEntry({ annSongId: i, linked_ids: { anilist: 100 + i } })));
    expect(await searchSongs("Gurenge")).toHaveLength(10);
  });

  it("collapses a rebroadcast onto the same anime and slot, keeping the richer copy", async () => {
    respond([
      songEntry({ annSongId: 10, isRebroadcast: true, HQ: "rerun.webm" }),
      songEntry({ annSongId: 99, HQ: "original.webm" }),
    ]);
    expect(await searchSongs("Gurenge")).toEqual([expect.objectContaining({ videoUrl: `${HOST}/original.webm` })]);
  });

  it("keeps the same song in a different anime as its own result", async () => {
    respond([songEntry({ annSongId: 1 }), songEntry({ annSongId: 2, linked_ids: { anilist: 77 } })]);
    expect((await searchSongs("Gurenge")).map((r) => r.animeAniListId)).toEqual([1, 77]);
  });

  it("falls back to the English anime title when the romanized one is missing", async () => {
    respond([songEntry({ animeJPName: "  " })]);
    expect(await searchSongs("Gurenge"))
      .toEqual([expect.objectContaining({ animeTitleRomaji: "Demon Slayer: Kimetsu no Yaiba" })]);
  });

  it.each([
    ["a dub", { isDub: true }],
    ["an insert song", { songType: "Insert Song" }],
    ["an entry with no AniList mapping", { linked_ids: { myanimelist: 1 } }],
    ["an entry with no playable media", { HQ: null, MQ: null, audio: null }],
    ["an entry with no annSongId", { annSongId: null }],
    ["an entry with no song name", { songName: "  " }],
    ["an entry with no anime title at all", { animeJPName: null, animeENName: null }],
  ])("drops %s", async (_label, overrides) => {
    respond([songEntry(overrides)]);
    expect(await searchSongs("Gurenge")).toEqual([]);
  });

  it.each([
    ["a network failure", () => fetch.mockRejectedValue(new Error("boom"))],
    ["a 503", () => fetch.mockResolvedValue(new Response("", { status: 503 }))],
    ["a non-array body", () => fetch.mockResolvedValue(Response.json({ detail: "nope" }))],
  ])("shares the theme lookup's failure classification for %s", async (_label, arrange) => {
    arrange();
    await expect(searchSongs("Gurenge")).rejects.toMatchObject({ statusCode: 503 });
  });

  it("treats a rejected search as a request error, not an outage", async () => {
    fetch.mockResolvedValue(new Response("", { status: 422 }));
    await expect(searchSongs("Gurenge")).rejects.not.toMatchObject({ statusCode: 503 });
  });
});

const performed = (artists: unknown[], overrides: Record<string, unknown> = {}) =>
  songEntry({ artists, ...overrides });

const artist = (id: number, ...names: string[]) => ({ id, names, line_up_id: 0, groups: null, members: null });

describe("AnisongDB artist search", () => {
  it("reduces matching entries to distinct artists and asks only for openings and endings", async () => {
    respond([
      performed([artist(8355, "YOASOBI")], { linked_ids: { anilist: 1 } }),
      performed([artist(8355, "YOASOBI")], { linked_ids: { anilist: 2 } }),
    ]);
    expect(await searchArtists("YOASOBI")).toEqual([{ id: 8355, name: "YOASOBI" }]);
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({
      artist_search_filter: { search: "YOASOBI", partial_match: true },
      filters: { song_types: ["opening", "ending"] },
      ignore_duplicate: true,
    });
  });

  it("drops a collaborator whose own name does not match the query", async () => {
    respond([performed([artist(4885, "LiSA"), artist(2537, "m-flo"), artist(5173, "Hyadain")])]);
    expect(await searchArtists("LiSA")).toEqual([{ id: 4885, name: "LiSA" }]);
  });

  it("keeps a near-miss that genuinely contains the query", async () => {
    respond([performed([artist(806, "ELISA")]), performed([artist(4885, "LiSA")], { linked_ids: { anilist: 2 } })]);
    expect(await searchArtists("LiSA")).toEqual([{ id: 4885, name: "LiSA" }, { id: 806, name: "ELISA" }]);
  });

  it("matches on any of an artist's romanizations but reports the primary name", async () => {
    respond([performed([artist(8798, "ano", "Ano (You'll Melt More!)")])]);
    expect(await searchArtists("you'll melt more")).toEqual([{ id: 8798, name: "ano" }]);
  });

  it("ranks a more prolific artist first when relevance ties", async () => {
    respond([
      performed([artist(2, "LiSA Two")], { linked_ids: { anilist: 1 } }),
      performed([artist(1, "LiSA One")], { linked_ids: { anilist: 2 } }),
      performed([artist(1, "LiSA One")], { linked_ids: { anilist: 3 } }),
    ]);
    expect((await searchArtists("LiSA")).map((a) => a.id)).toEqual([1, 2]);
  });

  it("caps a broad query at ten artists", async () => {
    respond(Array.from({ length: 25 }, (_, i) =>
      performed([artist(i + 1, `LiSA ${i}`)], { linked_ids: { anilist: i + 1 } })));
    expect(await searchArtists("LiSA")).toHaveLength(10);
  });

  it.each([
    ["a dub entry", { isDub: true }],
    ["an entry with no artists array", { artists: null }],
  ])("ignores %s", async (_label, overrides) => {
    respond([songEntry({ artists: [artist(4885, "LiSA")], ...overrides })]);
    expect(await searchArtists("LiSA")).toEqual([]);
  });

  it.each([
    ["an artist with no id", { names: ["LiSA"] }],
    ["an artist with no usable names", { id: 4885, names: ["  "] }],
  ])("skips %s", async (_label, broken) => {
    respond([performed([broken])]);
    expect(await searchArtists("LiSA")).toEqual([]);
  });

  it("shares the theme lookup's failure classification", async () => {
    fetch.mockRejectedValue(new Error("boom"));
    await expect(searchArtists("LiSA")).rejects.toMatchObject({ statusCode: 503 });
  });
});

describe("AnisongDB artist catalog", () => {
  it("returns every theme without ranking or capping them", async () => {
    respond(Array.from({ length: 25 }, (_, i) => songEntry({ annSongId: i, linked_ids: { anilist: i + 1 } })));
    expect(await fetchArtistCatalog(8355)).toHaveLength(25);
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({
      artist_ids: [8355],
      filters: { song_types: ["opening", "ending"] },
      ignore_duplicate: true,
    });
    expect(fetch.mock.calls[0]![0]).toBe("https://anisongdb.com/api/artist_ids_request");
  });

  it("applies the same rejection and de-duplication rules as song search", async () => {
    respond([
      songEntry({ annSongId: 1, isDub: true }),
      songEntry({ annSongId: 2, songType: "Insert Song", linked_ids: { anilist: 2 } }),
      songEntry({ annSongId: 3, linked_ids: { myanimelist: 1 } }),
      songEntry({ annSongId: 4, isRebroadcast: true, HQ: "rerun.webm" }),
      songEntry({ annSongId: 5, HQ: "original.webm" }),
    ]);
    expect(await fetchArtistCatalog(8355)).toEqual([expect.objectContaining({ videoUrl: `${HOST}/original.webm` })]);
  });

  it.each([0, -1, 1.5])("rejects %s as an artist id", async (id) => {
    await expect(fetchArtistCatalog(id)).rejects.toThrow("positive integer");
  });
});

describe("AnisongDB insert songs", () => {
  const insert = (overrides: Record<string, unknown> = {}) =>
    entry({ annSongId: 21049, songType: "Insert Song", songName: "Sis puella magica!", songArtist: "Eri Itou", animeJPName: "Mahou Shoujo Madoka Magica", ...overrides });
  const respondEach = (entries: unknown[]) => fetch.mockImplementation(async () => Response.json(entries));

  it("drops inserts unless they are asked for", async () => {
    respond([entry(), insert()]);
    expect((await themes()).map((theme) => theme.themeSlot)).toEqual(["OP1"]);
  });

  it("names an included insert by its annSongId", async () => {
    respond([entry(), insert()]);
    expect((await fetchThemesByMalId(1, 1, { includeInserts: true })).map((theme) => theme.themeSlot)).toEqual(["OP1", "IN-21049"]);
  });

  it("drops an insert with no annSongId or no title", async () => {
    respond([insert({ annSongId: null }), insert({ annSongId: 3, songName: " " })]);
    expect(await fetchThemesByMalId(1, 1, { includeInserts: true })).toEqual([]);
  });

  it("collapses copies of one insert onto the lowest id, keeping the richest media", async () => {
    respond([
      insert({ annSongId: 500, HQ: "rich.webm" }),
      insert({ annSongId: 21049, HQ: null, MQ: null }),
      insert({ annSongId: 21048, songName: "Credens justitiam" }),
    ]);
    const result = await fetchThemesByMalId(1, 1, { includeInserts: true });
    expect(result).toEqual([
      expect.objectContaining({ themeSlot: "IN-500", videoUrl: `${HOST}/rich.webm` }),
      expect.objectContaining({ themeSlot: "IN-21048", songTitle: "Credens justitiam" }),
    ]);
  });

  it("keeps the same title by a different artist as its own insert", async () => {
    respond([insert(), insert({ annSongId: 30000, songArtist: "Someone Else" })]);
    expect(await fetchThemesByMalId(1, 1, { includeInserts: true })).toHaveLength(2);
  });

  it("asks search for inserts only when they are included", async () => {
    respondEach([insert()]);
    expect(await searchSongs("sis")).toEqual([]);
    expect(JSON.parse(fetch.mock.calls[0]![1].body).filters).toEqual({ song_types: ["opening", "ending"] });

    const results = await searchSongs("sis", { includeInserts: true });
    expect(JSON.parse(fetch.mock.calls[1]![1].body).filters).toEqual({ song_types: ["opening", "ending", "insert"] });
    expect(results).toEqual([expect.objectContaining({ themeSlot: "IN-21049", songTitle: "Sis puella magica!" })]);
  });

  it("includes inserts in an artist catalog and artist search when asked", async () => {
    respondEach([insert({ artists: [{ id: 9, names: ["Eri Itou"] }] })]);
    expect(await fetchArtistCatalog(9, { includeInserts: true })).toEqual([expect.objectContaining({ themeSlot: "IN-21049" })]);
    await searchArtists("eri", { includeInserts: true });
    expect(JSON.parse(fetch.mock.calls[1]![1].body).filters).toEqual({ song_types: ["opening", "ending", "insert"] });
  });

  it("keeps one anime's insert apart from another anime's copy of the same song", async () => {
    respond([insert(), insert({ annSongId: 40000, linked_ids: { myanimelist: 2, anilist: 2 } })]);
    expect(await searchSongs("sis", { includeInserts: true })).toHaveLength(2);
  });
});

describe("fetchRandomSongs", () => {
  const sentBody = () => JSON.parse(fetch.mock.calls[0]![1].body as string);

  it("sends only a count without a difficulty, so unrated songs stay eligible", async () => {
    respond([entry()]);
    await fetchRandomSongs(10);
    expect(sentBody()).toEqual({ n: 10 });
  });

  it("sends the difficulty range and drops unrated songs", async () => {
    respond([entry()]);
    await fetchRandomSongs(10, { start: 50, end: 100 });
    expect(sentBody()).toEqual({ n: 10, filters: { difficulty: { start: 50, end: 100, include_no_difficulty: false } } });
  });

  it("merges song filters with the difficulty range and returns the vintage", async () => {
    respond([entry({ animeJPName: "Cowboy Bebop", animeENName: "Cowboy Bebop", animeVintage: "Fall 2013" })]);
    const songs = await fetchRandomSongs(5, { start: 0, end: 30 }, { song_types: ["opening"], genres: { require_all: ["Comedy"] } });
    expect(sentBody()).toEqual({
      n: 5,
      filters: { song_types: ["opening"], genres: { require_all: ["Comedy"] }, difficulty: { start: 0, end: 30, include_no_difficulty: false } },
    });
    expect(songs[0]!.animeVintage).toBe("Fall 2013");
    expect(songs[0]!.aniListId).toBe(1);
  });

  it("throws the unknown names when AnisongDB refuses a label", async () => {
    fetch.mockResolvedValue(Response.json({ detail: "Unknown tag(s): 'Made Up'." }, { status: 422 }));
    const error = await fetchRandomSongs(5, null, { tags: { exclude: ["Made Up"] } }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AnisongUnknownLabelsError);
    expect((error as AnisongUnknownLabelsError).labels).toEqual(["Made Up"]);
  });

  it("keeps any other refusal a plain request error", async () => {
    fetch.mockResolvedValue(Response.json({ detail: "n must be at most 500" }, { status: 422 }));
    const error = await fetchRandomSongs(900).catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(AnisongUnknownLabelsError);
    expect((error as Error).message).toContain("422");
  });
});

describe("fetchSongsByMalIds", () => {
  const sentBody = () => JSON.parse(fetch.mock.calls[0]![1].body as string);

  it("asks for nothing with no ids", async () => {
    expect(await fetchSongsByMalIds([])).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends the ids with the filters and a range that keeps unrated songs", async () => {
    respond([entry({ animeJPName: "Cowboy Bebop", linked_ids: { myanimelist: 1, anilist: 7 } })]);
    const songs = await fetchSongsByMalIds([1, 2], { start: 30, end: 49.9, includeUnrated: true }, { song_types: ["opening"] });
    expect(fetch.mock.calls[0]![0]).toMatch(/mal_ids_request$/);
    expect(sentBody()).toEqual({
      mal_ids: [1, 2],
      filters: { song_types: ["opening"], difficulty: { start: 30, end: 49.9, include_no_difficulty: true } },
    });
    expect(songs).toEqual([expect.objectContaining({ annSongId: 25, aniListId: 7, songTitle: "Tank!" })]);
  });

  it("reads a missing AniList id as null", async () => {
    respond([entry({ animeJPName: "Cowboy Bebop", linked_ids: { myanimelist: 1 } })]);
    expect((await fetchSongsByMalIds([1]))[0]!.aniListId).toBeNull();
  });

  it("throws the unknown names when AnisongDB refuses a label", async () => {
    fetch.mockResolvedValue(Response.json({ detail: "Unknown genre(s): 'Nope'." }, { status: 422 }));
    const error = await fetchSongsByMalIds([1], null, { genres: { require_all: ["Nope"] } }).catch((e: unknown) => e);
    expect((error as AnisongUnknownLabelsError).labels).toEqual(["Nope"]);
  });
});

describe("parseUnknownLabels", () => {
  it("reads tag and genre messages, one or several names", () => {
    expect(parseUnknownLabels("Unknown tag(s): 'zzznotatag'.")).toEqual(["zzznotatag"]);
    expect(parseUnknownLabels("Unknown genre(s): 'Nopegenre'.")).toEqual(["Nopegenre"]);
    expect(parseUnknownLabels("Unknown tag(s): 'a', 'fake B'.")).toEqual(["a", "fake B"]);
  });

  it("keeps an apostrophe inside a name", () => {
    expect(parseUnknownLabels("Unknown tag(s): 'Boys' Love', 'x'.")).toEqual(["Boys' Love", "x"]);
  });

  it("returns null for anything else", () => {
    expect(parseUnknownLabels("n must be at most 500")).toBeNull();
    expect(parseUnknownLabels(undefined)).toBeNull();
    expect(parseUnknownLabels({ detail: "Unknown tag(s): 'a'." })).toBeNull();
  });
});

describe("AnisongDB anime search", () => {
  it("sends an anime filter and lists the best-matching show first, openings before endings", async () => {
    respond([
      songEntry({ annSongId: 1, songType: "Ending 1", animeJPName: "Claymore", linked_ids: { anilist: 1818 } }),
      songEntry({ annSongId: 2, songType: "Opening 1", animeJPName: "Claymore", linked_ids: { anilist: 1818 } }),
      songEntry({ annSongId: 3, songType: "Opening 1", animeJPName: "Some Claymore Spinoff", linked_ids: { anilist: 5 } }),
    ]);
    expect((await searchSongsByAnime("claymore")).map((r) => r.annSongId)).toEqual([2, 1, 3]);
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({
      anime_search_filter: { search: "claymore", partial_match: true },
      filters: { song_types: ["opening", "ending"] },
      ignore_duplicate: true,
    });
  });
});

describe("rememberThemes", () => {
  const kept = new Map<string, unknown>();
  const key = (parts: unknown) => JSON.stringify(parts);
  beforeEach(() => {
    kept.clear();
    Object.assign(apiResponseCache, {
      isFresh: (_provider: string, parts: unknown) => kept.has(key(parts)),
      remember: (_provider: string, parts: unknown, _ttl: number, value: unknown) => void kept.set(key(parts), value),
    });
    vi.spyOn(apiResponseCache, "through").mockImplementation(async (_provider, parts, _ttl, run) => (kept.has(key(parts)) ? kept.get(key(parts)) : run()) as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it("looks shows up together, then answers each one's own lookup without asking again", async () => {
    respond([entry(), entry({ annSongId: 26, songName: "Other", linked_ids: { myanimelist: 3, anilist: 3 } })]);
    await rememberThemes([1, 2, 3, 1]);
    expect(JSON.parse(fetch.mock.calls[0]![1].body)).toEqual({ mal_ids: [1, 2, 3], ignore_duplicate: true });
    expect((await fetchThemesByMalId(1, 1)).map((theme) => theme.songTitle)).toEqual(["Tank!"]);
    expect(await fetchThemesByMalId(2, 2)).toEqual([]);
    expect((await fetchThemesByMalId(3, 3)).map((theme) => theme.songTitle)).toEqual(["Other"]);
    await rememberThemes([1, 2, 3]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
