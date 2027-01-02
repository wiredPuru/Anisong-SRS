import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/client.ts";
import { anime, artist, card, song } from "../db/schema.ts";
import { findAnimeByAniListId, getOrCreateArtist, upsertAnime, upsertSong } from "./lookup.ts";

vi.mock("../db/client.ts", async () => {
  const { default: Database } = await import("better-sqlite3");
  const { drizzle } = await import("drizzle-orm/better-sqlite3");
  const { migrate } = await import("drizzle-orm/better-sqlite3/migrator");
  const db = drizzle(new Database(":memory:"));
  migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db };
});

const raw = (id: number) => ({ id: 500 + id, title: { romaji: `Anime ${id}`, english: null, native: null }, resources: { nodes: [{ externalId: id, site: "ANILIST" }] } });
const fetch = vi.fn();
let createResolver: typeof import("./animeMetadata.ts").createAnimeMetadataResolver;
beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  fetch.mockReset();
  vi.stubGlobal("fetch", fetch);
  createResolver = (await import("./animeMetadata.ts")).createAnimeMetadataResolver;
  fetch.mockImplementation(async (url: string, init: RequestInit) => {
    if (url.includes("anilist.co")) return new Response("outage", { status: 403 });
    const { variables } = JSON.parse(String(init.body));
    return Response.json({ data: { filterAnimeByExternalSite: [raw(variables.id[0])] } });
  });
});
afterEach(() => {
  db.delete(card).run(); db.delete(song).run(); db.delete(artist).run(); db.delete(anime).run();
  vi.useRealTimers(); vi.unstubAllGlobals();
});

describe("metadata resolver during AniList downtime", () => {
  it("uses stored metadata without requesting either provider", async () => {
    const stored = upsertAnime({ aniListId: 1, animethemesId: 501, titleRomaji: "Stored", titleEnglish: "English", titleNative: "日本語", coverImageUrl: "cover.jpg" });
    fetch.mockRejectedValue(new Error("Providers must not be called"));
    expect(await createResolver().byAniListId(1)).toMatchObject({ aniListId: stored.aniListId, titleRomaji: stored.titleRomaji, titleEnglish: stored.titleEnglish, titleNative: stored.titleNative, coverImageUrl: stored.coverImageUrl, animethemesId: stored.animethemesId });
    expect(fetch).not.toHaveBeenCalled();
    expect(findAnimeByAniListId(1)).toEqual(stored);
  });

  it("returns checked filter details without refreshing their timestamp", async () => {
    const details = { year: 2006, season: "SPRING" as const, format: "TV", averageScore: 78, popularity: 42, genres: ["Comedy"], tags: [{ name: "Iyashikei", rank: 80 }] };
    const stored = upsertAnime({ aniListId: 1, animethemesId: 501, titleRomaji: "Stored", titleEnglish: null, titleNative: null, details });
    vi.advanceTimersByTime(60_000);
    expect(await createResolver().byAniListId(1)).toMatchObject({ details, aniListDetailsCheckedAt: stored.aniListDetailsCheckedAt });
    expect(findAnimeByAniListId(1)).toEqual(stored);
    expect(fetch).not.toHaveBeenCalled();
    const resolved = (await createResolver().byAniListId(1))!;
    expect(upsertAnime({ ...resolved, animethemesId: resolved.animethemesId ?? null })).toEqual(stored);
  });

  it("does not present unchecked default details as fetched metadata", async () => {
    upsertAnime({ aniListId: 1, animethemesId: null, titleRomaji: "Stored", titleEnglish: null, titleNative: null });
    expect((await createResolver().byAniListId(1))?.details).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])("rejects invalid ID %s before provider access", async (id) => {
    await expect(createResolver().byAniListId(id)).rejects.toThrow("positive integer");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("falls back for uncached anime and retains that choice in a long bulk import", async () => {
    const resolver = createResolver();
    expect(await resolver.byAniListId(1)).toMatchObject({ aniListId: 1, animethemesId: 501 });
    expect(await resolver.byAniListId(1)).not.toHaveProperty("details");
    vi.advanceTimersByTime(120_000);
    expect(await resolver.byAniListId(2)).toMatchObject({ aniListId: 2 });
    expect(fetch.mock.calls.filter(([url]) => String(url).includes("anilist.co"))).toHaveLength(1);
    fetch.mockResolvedValueOnce(Response.json({ data: { Media: { id: 3, title: { romaji: "Recovered", english: "Recovered EN", native: "復旧" } } } }));
    expect(await createResolver().byAniListId(3)).toMatchObject({ titleRomaji: "Recovered" });
  });

  it("resolves MAL's exact mapping to the richer stored AniList row", async () => {
    const stored = upsertAnime({ aniListId: 1, animethemesId: 501, titleRomaji: "Stored", titleEnglish: "English", titleNative: "日本語", coverImageUrl: "cover.jpg" });
    expect(await createResolver().byMalId(1)).toMatchObject({ aniListId: stored.aniListId, titleRomaji: stored.titleRomaji, titleEnglish: stored.titleEnglish, coverImageUrl: stored.coverImageUrl });
    expect(JSON.parse(fetch.mock.calls[1]![1].body).query).toContain("site: MAL");
  });

  it("does not fall back for primary not-found or validation failures", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Media: null } }));
    expect(await createResolver().byAniListId(1)).toBeNull();
    fetch.mockResolvedValueOnce(new Response("invalid", { status: 400 }));
    await expect(createResolver().byAniListId(1)).rejects.toThrow("rejected");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("reports backup failure instead of a missing MAL mapping", async () => {
    fetch.mockResolvedValue(new Response("outage", { status: 503 }));
    await expect(createResolver().byMalId(1)).rejects.toMatchObject({ statusCode: 503, statusMessage: expect.stringContaining("try again") });
  });

  it("preserves sparse fields, existing rows and cards, then accepts richer primary metadata", async () => {
    const stored = upsertAnime({ aniListId: 1, animethemesId: 501, titleRomaji: "Stored", titleEnglish: "English", titleNative: "日本語", coverImageUrl: "cover.jpg" });
    const performer = getOrCreateArtist("Singer");
    const songData = { animeId: stored.id, artistId: performer.id, title: "Opening", themeSlot: "OP1", animethemesThemeId: 123 };
    const theme = upsertSong(songData);
    const savedCard = db.insert(card).values({ songId: theme.id, animethemesAudioUrl: "https://a.animethemes.moe/clip.ogg", box: 4, streak: 3 }).returning().get();
    expect(upsertAnime({ aniListId: 1, animethemesId: null, titleRomaji: "Stored", titleEnglish: null, titleNative: null })).toEqual(stored);
    expect(upsertSong(songData).id).toBe(theme.id);
    expect(db.select().from(anime).all()).toHaveLength(1);
    expect(db.select().from(song).all()).toHaveLength(1);
    expect(db.select().from(card).all()).toEqual([savedCard]);
    upsertAnime({ aniListId: 1, animethemesId: 501, titleRomaji: "Stored", titleEnglish: "Better English", titleNative: "更新", coverImageUrl: "new-cover.jpg" });
    expect(findAnimeByAniListId(1)).toMatchObject({ id: stored.id, titleEnglish: "Better English", titleNative: "更新", coverImageUrl: "new-cover.jpg" });
  });

  it("keeps a song's native title and AnimeThemes id when a sparser provider re-imports it", () => {
    const stored = upsertAnime({ aniListId: 2, animethemesId: 502, titleRomaji: "Anime", titleEnglish: null, titleNative: null });
    const base = { animeId: stored.id, artistId: getOrCreateArtist("Seatbelts").id, themeSlot: "OP1", title: "Tank!" };
    const original = upsertSong({ ...base, titleNative: "タンク!", animethemesThemeId: 900 });
    // A slot only AnisongDB knows about carries neither field.
    expect(upsertSong({ ...base, titleNative: null, animethemesThemeId: null }))
      .toMatchObject({ id: original.id, titleNative: "タンク!", animethemesThemeId: 900 });
  });

  it("keeps stored AnimeThemes link slugs when a re-import has none, and replaces them with new ones", () => {
    const withSlug = { aniListId: 3, animethemesId: 503, titleRomaji: "Anime", titleEnglish: null, titleNative: null };
    const stored = upsertAnime({ ...withSlug, animethemesSlug: "bocchi_the_rock" });
    expect(upsertAnime({ ...withSlug, animethemesSlug: null })).toMatchObject({ id: stored.id, animethemesSlug: "bocchi_the_rock" });
    expect(upsertAnime(withSlug)).toMatchObject({ animethemesSlug: "bocchi_the_rock" });
    expect(upsertAnime({ ...withSlug, animethemesSlug: "renamed" })).toMatchObject({ animethemesSlug: "renamed" });

    const base = { animeId: stored.id, artistId: getOrCreateArtist("Kessoku Band").id, themeSlot: "OP1", title: "Seishun Complex", animethemesThemeId: 900 };
    const original = upsertSong({ ...base, animethemesVideoSlug: "OP1-NCBD1080" });
    expect(upsertSong({ ...base, animethemesThemeId: null, animethemesVideoSlug: null }))
      .toMatchObject({ id: original.id, animethemesVideoSlug: "OP1-NCBD1080" });
    expect(upsertSong(base)).toMatchObject({ animethemesVideoSlug: "OP1-NCBD1080" });
    expect(upsertSong({ ...base, animethemesVideoSlug: "OP1v2" })).toMatchObject({ animethemesVideoSlug: "OP1v2" });
  });

  it("uses title defaults and no cover for a fresh sparse row", () => {
    expect(upsertAnime({ aniListId: 1, animethemesId: 501, titleRomaji: "Romaji", titleEnglish: null, titleNative: null })).toMatchObject({ titleEnglish: "Romaji", titleNative: "Romaji", coverImageUrl: null });
  });

  it("writes AniList details with a checked stamp and keeps them when a later upsert has none", () => {
    const details = { year: 2006, season: "SPRING" as const, format: "TV", averageScore: 78, genres: ["Comedy"], tags: [{ name: "Iyashikei", rank: 80 }] };
    const base = { aniListId: 1, animethemesId: null, titleRomaji: "Romaji", titleEnglish: null, titleNative: null };
    expect(upsertAnime(base)).toMatchObject({ year: null, genres: [], tags: [], aniListDetailsCheckedAt: null });
    const fetched = upsertAnime({ ...base, details });
    expect(fetched).toMatchObject(details);
    expect(fetched.aniListDetailsCheckedAt).toBeInstanceOf(Date);
    expect(upsertAnime({ ...base, titleRomaji: "Renamed" })).toMatchObject({ ...details, titleRomaji: "Renamed", aniListDetailsCheckedAt: fetched.aniListDetailsCheckedAt });
    expect(upsertAnime({ ...base, details: { ...details, averageScore: null, genres: [] } })).toMatchObject({ averageScore: null, genres: [] });
  });
});


describe("fallback anime search", () => {
  it("uses primary results and treats a successful empty search normally", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: { Page: { media: [{ id: 1, title: { romaji: "Primary", english: null, native: null } }] } } }))
      .mockResolvedValueOnce(Response.json({ data: { Page: { media: [] } } }));
    expect(await createResolver().search("primary")).toEqual([{ aniListId: 1, malId: null, titleRomaji: "Primary", titleEnglish: null, titleNative: null, coverImageUrl: null }]);
    expect(await createResolver().search("empty")).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("returns only candidate fields, with richer stored metadata where available", async () => {
    upsertAnime({ aniListId: 1, animethemesId: 501, titleRomaji: "Stored", titleEnglish: "English", titleNative: "日本語", coverImageUrl: "cover.jpg" });
    fetch.mockResolvedValueOnce(new Response("", { status: 403 }))
      .mockResolvedValueOnce(Response.json({ data: { search: { anime: { data: [raw(1), raw(2), raw(2)] } } } }));
    expect(await createResolver().search("anime")).toEqual([
      { aniListId: 1, malId: null, titleRomaji: "Stored", titleEnglish: "English", titleNative: "日本語", coverImageUrl: "cover.jpg" },
      { aniListId: 2, malId: null, titleRomaji: "Anime 2", titleEnglish: null, titleNative: null, coverImageUrl: null },
    ]);
  });

  it("distinguishes an empty fallback search from a dual outage", async () => {
    fetch.mockResolvedValueOnce(new Response("", { status: 403 }))
      .mockResolvedValueOnce(Response.json({ data: { search: { anime: { data: [] } } } }))
      .mockResolvedValueOnce(new Response("", { status: 503 }));
    expect(await createResolver().search("missing")).toEqual([]);
    await expect(createResolver().search("outage")).rejects.toMatchObject({ statusCode: 503, statusMessage: expect.stringContaining("try again") });
  });

  it("does not hide search query validation failures behind the backup", async () => {
    fetch.mockResolvedValue(Response.json({ errors: [{ message: "Cannot query field wrong" }] }));
    await expect(createResolver().search("query")).rejects.toThrow("rejected");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
