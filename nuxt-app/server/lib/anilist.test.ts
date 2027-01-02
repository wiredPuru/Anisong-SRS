import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiResponseCache } from "../utils/apiCache.ts";

const media = { id: 1, title: { romaji: "Cowboy Bebop", english: null, native: "カウボーイビバップ" }, coverImage: { large: "cover.jpg" } };
const fetch = vi.fn();
let client: typeof import("./anilist.ts");
beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-09T12:00:00Z"));
  fetch.mockReset();
  vi.stubGlobal("fetch", fetch);
  client = await import("./anilist.ts");
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("fresh AniList metadata requests", () => {
  const completeMedia = { ...media, genres: [], tags: [], season: null, format: "TV", averageScore: null, popularity: null };

  it("bypasses the response cache even while cached data is fresh", async () => {
    const cached = vi.spyOn(apiResponseCache, "through").mockRejectedValue(new Error("Cache must not be read"));
    fetch.mockResolvedValue(Response.json({ data: { Media: completeMedia } }));
    expect(await client.fetchAnimeFromAniListFresh(1)).toMatchObject({ aniListId: 1, details: { format: "TV" } });
    expect(cached).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("does not report cached success on an outage and honors the recovery cooldown", async () => {
    const cached = vi.spyOn(apiResponseCache, "through").mockRejectedValue(new Error("Cache must not be read"));
    fetch.mockResolvedValue(new Response("outage", { status: 429, headers: { "retry-after": "120" } }));
    await expect(client.fetchAnimeFromAniListFresh(1)).rejects.toMatchObject({ statusCode: 503 });
    await expect(client.fetchAnimeFromAniListFresh(1)).rejects.toMatchObject({ statusCode: 503 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(cached).not.toHaveBeenCalled();
    vi.advanceTimersByTime(120_000);
    fetch.mockResolvedValue(Response.json({ data: { Media: completeMedia } }));
    await expect(client.fetchAnimeFromAniListFresh(1)).resolves.toMatchObject({ aniListId: 1 });
  });

  it.each([media, { ...completeMedia, id: 2 }, { ...completeMedia, genres: "bad" }, { ...completeMedia, title: { romaji: "" } }])("rejects malformed or mismatched refresh metadata", async (invalid) => {
    fetch.mockResolvedValue(Response.json({ data: { Media: invalid } }));
    await expect(client.fetchAnimeFromAniListFresh(1)).rejects.toMatchObject({ statusCode: 503 });
  });

  it("returns genuine not-found without falling back", async () => {
    fetch.mockResolvedValue(Response.json({ data: { Media: null } }));
    expect(await client.fetchAnimeFromAniListFresh(1)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("AniList search order", () => {
  it("asks for popularity order only when told to", async () => {
    fetch.mockImplementation(async () => Response.json({ data: { Page: { media: [] } } }));
    await client.searchAnimeOnAniList("kaguya");
    await client.searchAnimeOnAniList("kaguya", true);
    const sent = fetch.mock.calls.map((call) => JSON.parse(String((call[1] as RequestInit).body)).variables);
    expect(sent).toEqual([{ search: "kaguya", perPage: 10 }, { search: "kaguya", perPage: 10, sort: ["POPULARITY_DESC"] }]);
  });
});

describe("AniList availability and recovery", () => {
  it("preserves successful metadata, empty searches and genuine not-found results", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Media: media } }))
      .mockResolvedValueOnce(Response.json({ data: { Page: { media: [] } } }))
      .mockResolvedValueOnce(Response.json({ data: { Media: null } }))
      .mockResolvedValueOnce(new Response("Not found", { status: 404 }));
    expect(await client.fetchAnimeFromAniList(1)).toMatchObject({ aniListId: 1, titleNative: "カウボーイビバップ", coverImageUrl: "cover.jpg" });
    expect(await client.searchAnimeOnAniList("none")).toEqual([]);
    expect(await client.fetchAnimeFromAniList(2)).toBeNull();
    expect(await client.fetchAnimeFromAniList(3)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it.each([{}, { Media: {} }, { Media: { ...media, id: 2 } }])("opens the cooldown on unusable or mismatched metadata", async (data) => {
    fetch.mockResolvedValue(Response.json({ data }));
    await expect(client.fetchAnimeFromAniList(1)).rejects.toMatchObject({ statusCode: 503 });
    await expect(client.fetchAnimeFromAniList(1)).rejects.toMatchObject({ statusCode: 503 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([null, "120", "Wed, 09 Sep 2026 12:03:00 GMT"])("bypasses all operations during cooldown and recovers (Retry-After %s)", async (retryAfter) => {
    fetch.mockResolvedValueOnce(new Response("outage", { status: retryAfter ? 429 : 403, headers: retryAfter ? { "retry-after": retryAfter } : {} }));
    await expect(client.fetchAnimeFromAniList(1)).rejects.toThrow();
    await expect(client.searchAnimeOnAniList("Bebop")).rejects.toThrow();
    await expect(client.fetchAnimeFromAniListByMalId(1)).rejects.toThrow();
    await expect(client.fetchAniListCompletedList("public-user")).rejects.toThrow("temporarily unavailable");
    const delay = retryAfter === null ? 60_000 : retryAfter === "120" ? 120_000 : 180_000;
    vi.advanceTimersByTime(delay - 1);
    await expect(client.fetchAnimeFromAniList(1)).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    fetch.mockResolvedValue(Response.json({ data: { Media: media } }));
    expect(await client.fetchAnimeFromAniList(1)).toMatchObject({ aniListId: 1 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("lets only one recovery probe through concurrently", async () => {
    fetch.mockResolvedValueOnce(new Response("", { status: 503 }));
    await expect(client.fetchAnimeFromAniList(1)).rejects.toThrow();
    vi.advanceTimersByTime(60_000);
    let finish!: (response: Response) => void;
    fetch.mockImplementationOnce(() => new Promise<Response>((resolve) => { finish = resolve; }));
    const recovery = client.fetchAnimeFromAniList(1);
    await expect(client.fetchAnimeFromAniListByMalId(1)).rejects.toThrow();
    finish(Response.json({ data: { Media: media } }));
    await expect(recovery).resolves.toMatchObject({ aniListId: 1 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("does not let an older successful request clear a newer outage cooldown", async () => {
    let finish!: (response: Response) => void;
    fetch.mockImplementationOnce(() => new Promise<Response>((resolve) => { finish = resolve; }))
      .mockResolvedValueOnce(new Response("outage", { status: 403 }));
    const older = client.fetchAnimeFromAniList(1);
    await expect(client.fetchAnimeFromAniList(2)).rejects.toThrow();
    finish(Response.json({ data: { Media: media } }));
    await expect(older).resolves.toMatchObject({ aniListId: 1 });
    await expect(client.fetchAnimeFromAniList(3)).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("accepts AniList's GraphQL not-found error without cooling down", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Media: null }, errors: [{ status: 404, message: "Not Found." }] }))
      .mockResolvedValueOnce(Response.json({ data: { Media: media } }));
    expect(await client.fetchAnimeFromAniList(2)).toBeNull();
    await expect(client.fetchAnimeFromAniList(1)).resolves.toMatchObject({ aniListId: 1 });
  });

  it("does not cool down on validation errors", async () => {
    fetch.mockResolvedValueOnce(Response.json({ errors: [{ extensions: { code: "BAD_USER_INPUT" } }] }))
      .mockResolvedValueOnce(Response.json({ data: { Media: media } }));
    await expect(client.fetchAnimeFromAniList(1)).rejects.toThrow("rejected");
    await expect(client.fetchAnimeFromAniList(1)).resolves.toMatchObject({ aniListId: 1 });
  });

  it("carries idMal through both by-id queries, treating a missing one as null", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Media: { ...media, idMal: 1 } } }))
      .mockResolvedValueOnce(Response.json({ data: { Media: { ...media, idMal: null } } }))
      .mockResolvedValueOnce(Response.json({ data: { Media: media } }));
    expect(await client.fetchAnimeFromAniList(1)).toMatchObject({ malId: 1 });
    expect(await client.fetchAnimeFromAniList(1)).toMatchObject({ malId: null });
    expect(await client.fetchAnimeFromAniListByMalId(1)).toMatchObject({ malId: null });
    const byId = JSON.parse(fetch.mock.calls[0]![1].body).query;
    expect(byId).toContain("Media(id: $id");
    expect(byId).toContain("idMal");
  });

  it.each(["1", 0, -5, 1.5])("refuses %s as an idMal rather than passing on a bad mapping", async (idMal) => {
    fetch.mockResolvedValue(Response.json({ data: { Media: { ...media, idMal } } }));
    await expect(client.fetchAnimeFromAniList(1)).rejects.toMatchObject({ statusCode: 503 });
  });

  it("distinguishes a missing list user from an empty completed list", async () => {
    fetch.mockResolvedValueOnce(new Response("", { status: 404 }))
      .mockResolvedValueOnce(Response.json({ data: { MediaListCollection: { lists: [] } } }));
    await expect(client.fetchAniListCompletedList("missing")).rejects.toBeInstanceOf(client.AniListUserNotFoundError);
    expect(await client.fetchAniListCompletedList("empty")).toEqual([]);
  });
});

describe("AniList details", () => {
  const details = {
    season: "SPRING",
    seasonYear: 2006,
    startDate: { year: 2006 },
    format: "TV",
    averageScore: 78,
    popularity: 120000,
    genres: ["Comedy", "Slice of Life"],
    tags: [{ name: "Cute Girls Doing Cute Things", rank: 92, isMediaSpoiler: false }],
    studios: { nodes: [{ name: "Kyoto Animation" }] },
  };

  it("parses details from both by-id queries and selects them in each", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Media: { ...media, ...details } } }))
      .mockResolvedValueOnce(Response.json({ data: { Media: { ...media, ...details } } }));
    const expected = { year: 2006, season: "SPRING", format: "TV", averageScore: 78, popularity: 120000, genres: ["Comedy", "Slice of Life"], tags: [{ name: "Cute Girls Doing Cute Things", rank: 92 }], studios: ["Kyoto Animation"] };
    expect((await client.fetchAnimeFromAniList(1))?.details).toEqual(expected);
    expect((await client.fetchAnimeFromAniListByMalId(1))?.details).toEqual(expected);
    for (const call of fetch.mock.calls) {
      const query: string = JSON.parse(call[1].body).query;
      expect(query).toContain("tags { name rank }");
      expect(query).toMatch(/\bseason\b/);
      expect(query).toContain("studios(isMain: true) { nodes { name } }");
    }
  });

  it("falls back to startDate.year and keeps unknown fields null", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Media: { ...media, seasonYear: null, startDate: { year: 1998 }, format: null, averageScore: null, popularity: null, genres: [], tags: [] } } }))
      .mockResolvedValueOnce(Response.json({ data: { Media: { ...media, seasonYear: null, startDate: null, format: null, averageScore: null, popularity: null, genres: [], tags: [] } } }));
    expect((await client.fetchAnimeFromAniList(1))?.details).toEqual({ year: 1998, season: null, format: null, averageScore: null, popularity: null, genres: [], tags: [], studios: [] });
    expect((await client.fetchAnimeFromAniList(1))?.details?.year).toBeNull();
  });

  it.each([
    ["WINTER", "WINTER"], ["SPRING", "SPRING"], ["SUMMER", "SUMMER"], ["FALL", "FALL"],
    [null, null], [undefined, null], ["AUTUMN", null], [3, null],
  ])("maps season %o to %o", async (season, expected) => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Media: { ...media, ...details, season } } }));
    expect((await client.fetchAnimeFromAniList(1))?.details?.season).toBe(expected);
  });

  it.each([
    [{ nodes: [{ name: " Shaft " }, { name: "Shaft" }, { name: "" }, { id: 7 }, null] }, ["Shaft"]],
    [{ nodes: [{ name: "A-1 Pictures" }, { name: "CloverWorks" }] }, ["A-1 Pictures", "CloverWorks"]],
    [null, []], [undefined, []], [{ nodes: "Shaft" }, []],
  ])("reads main studios %o as %o without failing the import", async (studios, expected) => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Media: { ...media, ...details, studios } } }));
    expect((await client.fetchAnimeFromAniList(1))?.details?.studios).toEqual(expected);
  });

  it("leaves details undefined when a query did not select them", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Page: { media: [media] } } }));
    expect((await client.searchAnimeOnAniList("Bebop"))[0]!.details).toBeUndefined();
  });

  it.each([{ genres: "Comedy" }, { tags: [{ name: "Moe" }] }, { averageScore: "78" }, { startDate: { year: "2006" } }])(
    "opens the cooldown on malformed details (%o)",
    async (bad) => {
      fetch.mockResolvedValue(Response.json({ data: { Media: { ...media, ...details, ...bad } } }));
      await expect(client.fetchAnimeFromAniList(1)).rejects.toMatchObject({ statusCode: 503 });
      await expect(client.fetchAnimeFromAniList(1)).rejects.toMatchObject({ statusCode: 503 });
      expect(fetch).toHaveBeenCalledTimes(1);
    },
  );

  it("batches ids 50 at a time and omits ids AniList did not return", async () => {
    const ids = Array.from({ length: 51 }, (_, i) => i + 1);
    fetch.mockResolvedValueOnce(Response.json({ data: { Page: { media: [{ id: 1, ...details }, { id: 7, ...details, averageScore: null }] } } }))
      .mockResolvedValueOnce(Response.json({ data: { Page: { media: [] } } }));
    const found = await client.fetchAnimeDetailsByIds(ids);
    expect([...found.keys()]).toEqual([1, 7]);
    expect(found.get(7)?.averageScore).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[0]![1].body).variables.ids).toHaveLength(50);
    expect(JSON.parse(fetch.mock.calls[1]![1].body).variables.ids).toEqual([51]);
  });

  it("collects covers apart from the details", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Page: { media: [{ id: 1, coverImage: { large: "https://img/1.jpg" }, ...details }, { id: 2, coverImage: null, ...details }] } } }));
    const covers = new Map<number, string>();
    const found = await client.fetchAnimeDetailsByIds([1, 2], covers);
    expect([...covers]).toEqual([[1, "https://img/1.jpg"]]);
    expect(found.get(1)).not.toHaveProperty("coverImageUrl");
  });

  it("rejects a batch entry without details", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Page: { media: [{ id: 1 }] } } }));
    await expect(client.fetchAnimeDetailsByIds([1])).rejects.toMatchObject({ statusCode: 503 });
  });

  it("makes no request for an empty id list", async () => {
    expect((await client.fetchAnimeDetailsByIds([])).size).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("fetchAniListIdsByMalIds", () => {
  it("maps MAL ids to AniList ids 50 at a time, leaving unmatched ids out", async () => {
    const ids = Array.from({ length: 51 }, (_, i) => i + 1);
    fetch.mockResolvedValueOnce(Response.json({ data: { Page: { media: [{ id: 101, idMal: 1 }, { id: 130, idMal: 30 }] } } }))
      .mockResolvedValueOnce(Response.json({ data: { Page: { media: [] } } }));
    const found = await client.fetchAniListIdsByMalIds(ids);
    expect([...found]).toEqual([[1, 101], [30, 130]]);
    expect(JSON.parse(fetch.mock.calls[0]![1].body).query).toContain("idMal_in");
    expect(JSON.parse(fetch.mock.calls[1]![1].body).variables.ids).toEqual([51]);
  });

  it("rejects an entry without an idMal", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Page: { media: [{ id: 101, idMal: null }] } } }));
    await expect(client.fetchAniListIdsByMalIds([1])).rejects.toMatchObject({ statusCode: 503 });
  });
});

describe("related shows", () => {
  const node = (id: number, type = "ANIME") => ({ id, idMal: id * 10, type, title: { romaji: `Show ${id}` }, startDate: { year: 2014 } });
  const edge = (relationType: string, related: object) => ({ relationType, node: related });

  it("lists the show first, then its seasons, OVAs and films, once each", async () => {
    const sequel = { ...node(2), relations: { edges: [edge("PREQUEL", node(1)), edge("SIDE_STORY", node(3))] } };
    const relations = { edges: [edge("SEQUEL", sequel), edge("ADAPTATION", node(8, "MANGA")), edge("CHARACTER", node(9))] };
    fetch.mockResolvedValue(Response.json({ data: { Media: { ...node(1), relations } } }));
    const family = await client.fetchAnimeFamily(1);
    expect(family.map((member) => member.aniListId)).toEqual([1, 2, 3]);
    expect(family[1]).toEqual({ aniListId: 2, malId: 20, title: "Show 2", names: ["Show 2"], year: 2014 });
  });
});

it("lists the seasons and films related to each show, leaving manga and crossovers out", async () => {
  const cached = vi.spyOn(apiResponseCache, "through").mockImplementation((_provider, _parts, _ttl, run) => run());
  const edge = (relationType: string, id: number, type = "ANIME") => ({ relationType, node: { id, type } });
  fetch.mockResolvedValue(Response.json({ data: { Page: { media: [{ id: 1, relations: { edges: [edge("SEQUEL", 2), edge("ADAPTATION", 3, "MANGA"), edge("CHARACTER", 4)] } }] } } }));
  expect([...(await client.fetchRelatedAnime([1, 9]))]).toEqual([[1, [2]]]);
  expect(cached).toHaveBeenCalledTimes(1);
});

describe("rememberAnime", () => {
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
  const show = (id: number, idMal: number | null) => ({ ...media, id, idMal, genres: [], tags: [] });

  it("looks shows up together, then answers each one's own lookup without asking again", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Page: { media: [show(9101, 9201), show(9102, null)] } } }));
    await client.rememberAnime([9101, 9102, 9101], "id");
    expect(JSON.parse(fetch.mock.calls[0]![1].body).variables.ids).toEqual([9101, 9102]);
    expect(await client.fetchAnimeFromAniList(9101)).toMatchObject({ aniListId: 9101, malId: 9201, details: { genres: [] } });
    expect(await client.fetchAnimeFromAniListByMalId(9201)).toMatchObject({ aniListId: 9101 });
    expect(await client.fetchAnimeFromAniList(9102)).toMatchObject({ malId: null });
    await client.rememberAnime([9101, 9102], "id");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("asks by MAL id, 50 at a time", async () => {
    fetch.mockImplementation(async () => Response.json({ data: { Page: { media: [] } } }));
    await client.rememberAnime(Array.from({ length: 51 }, (_, i) => 9300 + i), "idMal");
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[0]![1].body).query).toContain("idMal_in");
  });
});
