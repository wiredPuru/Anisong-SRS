import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchAnimeMetadataFromAnimeThemes,
  fetchAnimeThemesByAniListId,
  fetchArtistThemesBySlug,
  fetchSeriesThemesByAniListIds, fetchThemeTitlesByAniListIds, fetchThemeVersionsByAniListId,
  rememberAnimeThemes,
  searchAnimeOnAnimeThemes,
  searchArtistsOnAnimeThemes,
  searchSongsOnAnimeThemes,
} from "./animethemes.ts";
import { apiResponseCache } from "../utils/apiCache.ts";

const record = (id = 521, aniListId: unknown = 1) => ({ id, title: { romaji: "Cowboy Bebop", english: null, native: null }, resources: { nodes: [{ externalId: aniListId, site: "ANILIST" }] } });
const fetch = vi.fn();
beforeEach(() => { fetch.mockReset(); vi.stubGlobal("fetch", fetch); });
afterEach(() => vi.unstubAllGlobals());

describe("AnimeThemes identity mapping", () => {
  it.each(["ANILIST", "MAL"] as const)("uses exact %s IDs and omits unavailable cover art", async (site) => {
    fetch.mockResolvedValue(Response.json({ data: { filterAnimeByExternalSite: [record()] } }));
    expect(await fetchAnimeMetadataFromAnimeThemes(1, site)).toEqual({ aniListId: 1, animethemesId: 521, titleRomaji: "Cowboy Bebop", titleEnglish: null, titleNative: null });
    const body = JSON.parse(fetch.mock.calls[0]![1].body);
    expect(body.variables).toEqual({ id: [1] });
    expect(body.query).toContain(`site: ${site}, id: $id`);
    expect(body.query).toContain("externalId site");
  });

  it.each([null, -1, 0, 1.5, "1", undefined])("skips invalid mappings (%s) without substituting the AnimeThemes ID", async (id) => {
    fetch.mockResolvedValue(Response.json({ data: { filterAnimeByExternalSite: [record(521, id)] } }));
    // undefined invokes the fixture's default, so explicitly remove the mapping.
    if (id === undefined) fetch.mockResolvedValue(Response.json({ data: { filterAnimeByExternalSite: [{ ...record(), resources: { nodes: [] } }] } }));
    expect(await fetchAnimeMetadataFromAnimeThemes(1, "MAL")).toBeNull();
  });

  it("rejects conflicting or mismatched exact mappings", async () => {
    for (const records of [[record(521, 2)], [record(), record(522, 1)], [record(), record(522, 2)]]) {
      fetch.mockResolvedValue(Response.json({ data: { filterAnimeByExternalSite: records } }));
      await expect(fetchAnimeMetadataFromAnimeThemes(1, "ANILIST")).rejects.toMatchObject({ statusCode: 503 });
    }
  });

  it("returns valid distinct search candidates, omitting conflicts and invalid mappings", async () => {
    fetch.mockResolvedValue(Response.json({ data: { search: { anime: { data: [record(), record(), record(600, 2), record(601, 2), record(700, null), record(800, 3)] } } } }));
    expect((await searchAnimeOnAnimeThemes("Bebop")).map((anime) => anime.aniListId)).toEqual([1, 3]);
  });

  it("caps valid search results at ten", async () => {
    fetch.mockResolvedValue(Response.json({ data: { search: { anime: { data: Array.from({ length: 15 }, (_, i) => record(500 + i, i + 1)) } } } }));
    expect(await searchAnimeOnAnimeThemes("anime")).toHaveLength(10);
  });

  it("keeps empty results distinct from a failed or malformed backup", async () => {
    fetch.mockResolvedValueOnce(Response.json({ data: { filterAnimeByExternalSite: [] } }))
      .mockResolvedValueOnce(Response.json({ data: {} }))
      .mockResolvedValueOnce(new Response("", { status: 503 }));
    expect(await fetchAnimeMetadataFromAnimeThemes(1, "MAL")).toBeNull();
    await expect(fetchAnimeMetadataFromAnimeThemes(1, "MAL")).rejects.toThrow();
    await expect(searchAnimeOnAnimeThemes("Bebop")).rejects.toThrow();
  });
});

describe("AnimeThemes theme titles by AniList id", () => {
  const theme = (id: number, romaji: string | null, native: string | null = null) => ({ id, song: romaji || native ? { title: { romaji, native } } : null });
  const anime = (id: number, aniListIds: unknown[], themes: unknown[]) => ({ id, resources: { nodes: aniListIds.map((externalId) => ({ externalId, site: "ANILIST" })) }, themes: themes });
  const answer = (records: unknown[]) => fetch.mockResolvedValue(Response.json({ data: { filterAnimeByExternalSite: records } }));

  it("sends every id in one request", async () => {
    answer([]);
    await fetchThemeTitlesByAniListIds([1, 2, 3]);
    expect(fetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetch.mock.calls[0]![1].body);
    expect(body.variables).toEqual({ anilistId: [1, 2, 3] });
    expect(body.query).toContain("site: ANILIST, id: $anilistId");
  });

  it("maps each anime back to the AniList id it was asked for", async () => {
    answer([anime(521, [1], [theme(9, "Tank!")]), anime(522, [2], [theme(10, "Blue")])]);
    expect(await fetchThemeTitlesByAniListIds([1, 2])).toEqual(new Map([
      [1, { animethemesId: 521, animethemesSlug: null, themes: [{ animethemesThemeId: 9, songTitle: "Tank!", animethemesVideoSlug: null, videoUrl: null, audioUrl: null }] }],
      [2, { animethemesId: 522, animethemesSlug: null, themes: [{ animethemesThemeId: 10, songTitle: "Blue", animethemesVideoSlug: null, videoUrl: null, audioUrl: null }] }],
    ]));
  });

  it("omits an id AnimeThemes has no entry for", async () => {
    answer([anime(521, [1], [theme(9, "Tank!")])]);
    expect((await fetchThemeTitlesByAniListIds([1, 2])).has(2)).toBe(false);
  });

  it("falls back to the native title, and drops a theme with no song title", async () => {
    answer([anime(521, [1], [theme(9, null, "タンク!"), theme(10, null, null)])]);
    expect((await fetchThemeTitlesByAniListIds([1])).get(1)!.themes).toEqual([{ animethemesThemeId: 9, songTitle: "タンク!", animethemesVideoSlug: null, videoUrl: null, audioUrl: null }]);
  });

  it.each([null, -1, 0, 1.5, "1"])("skips an invalid mapping (%s) rather than guessing", async (id) => {
    answer([anime(521, [id], [theme(9, "Tank!")])]);
    expect((await fetchThemeTitlesByAniListIds([1])).size).toBe(0);
  });

  it("ignores an anime mapped to an id that was not asked for", async () => {
    answer([anime(521, [99], [theme(9, "Tank!")])]);
    expect((await fetchThemeTitlesByAniListIds([1])).size).toBe(0);
  });

  it("carries the anime slug, and each theme's video slug and clip", async () => {
    answer([{
      ...anime(521, [1], [{
        ...theme(9, "Tank!"),
        type: "OP",
        sequence: 1,
        group: null,
        entries: [{ version: 1, videos: { nodes: [{ tags: "NCBD1080", link: "v.webm", audio: { link: "a.ogg" } }] } }],
      }]),
      slug: "cowboy_bebop",
    }]);
    expect((await fetchThemeTitlesByAniListIds([1])).get(1)).toEqual({
      animethemesId: 521,
      animethemesSlug: "cowboy_bebop",
      themes: [{ animethemesThemeId: 9, songTitle: "Tank!", animethemesVideoSlug: "OP1-NCBD1080", videoUrl: "v.webm", audioUrl: "a.ogg" }],
    });
    const { query } = JSON.parse(fetch.mock.calls[0]![1].body);
    for (const field of ["slug", "type", "sequence", "group { slug }", "version", "tags"]) expect(query).toContain(field);
  });

  it("skips a malformed record but keeps the well-formed ones", async () => {
    answer([{ id: 1 }, anime(521, [1], [theme(9, "Tank!")])]);
    expect([...(await fetchThemeTitlesByAniListIds([1])).keys()]).toEqual([1]);
  });

  it("treats a missing result list as an outage, not as nothing matching", async () => {
    fetch.mockResolvedValue(Response.json({ data: {} }));
    await expect(fetchThemeTitlesByAniListIds([1])).rejects.toMatchObject({ statusCode: 503 });
  });
});

describe("AnimeThemes link slugs on anime import", () => {
  const video = (tags: unknown = null) => ({ link: "https://v.animethemes.moe/Bocchi-OP1.webm", tags, audio: null });
  const theme = (overrides: Record<string, unknown> = {}) => ({
    id: 9,
    slug: "OP1",
    type: "OP",
    sequence: 1,
    group: null,
    song: { title: { romaji: "Seishun Complex", native: null }, staff: [] },
    entries: [{ version: 1, videos: { nodes: [video("NCBD1080")] } }],
    ...overrides,
  });
  const answer = (record: Record<string, unknown>) =>
    fetch.mockResolvedValue(Response.json({ data: { filterAnimeByExternalSite: [{ id: 521, slug: "bocchi_the_rock", themes: [theme()], ...record }] } }));

  it("asks for every part of the page slug", async () => {
    answer({});
    await fetchAnimeThemesByAniListId(1);
    const { query } = JSON.parse(fetch.mock.calls[0]![1].body);
    for (const field of ["slug", "type", "sequence", "group { slug }", "version", "tags"]) expect(query).toContain(field);
  });

  it("returns the anime slug and each theme's video slug", async () => {
    answer({ themes: [theme(), theme({ id: 10, type: "ED", sequence: 2, group: { slug: "dub" }, entries: [{ version: 2, videos: { nodes: [video()] } }] })] });
    const result = await fetchAnimeThemesByAniListId(1);
    expect(result!.animethemesSlug).toBe("bocchi_the_rock");
    expect(result!.themes.map((t) => t.animethemesVideoSlug)).toEqual(["OP1-NCBD1080", "ED2v2-dub"]);
  });

  it("leaves out insert songs, which AnimeThemes puts under one slot", async () => {
    answer({ themes: [theme(), theme({ id: 10, slug: "IN", type: "IN" })] });
    expect((await fetchAnimeThemesByAniListId(1))!.themes.map((t) => t.themeSlot)).toEqual(["OP1"]);
  });

  it("leaves slugs null when fields are missing or malformed, without failing the import", async () => {
    answer({
      slug: 42,
      themes: [
        theme({ type: null }),
        theme({ id: 10, entries: [] }),
        theme({ id: 11, type: "OP", sequence: "2", group: "dub", entries: [{ version: "3", videos: { nodes: [video(7)] } }] }),
      ],
    });
    const result = await fetchAnimeThemesByAniListId(1);
    expect(result!.animethemesSlug).toBeNull();
    expect(result!.themes.map((t) => t.animethemesVideoSlug)).toEqual([null, null, "OP1"]);
  });
});

describe("AnimeThemes series themes", () => {
  const theme = (slug: string, romaji: string | null) => ({
    slug,
    song: romaji ? { title: { romaji, native: null }, staff: [{ role: "Performance", artist: { name: { main: "Artist" } } }] } : null,
    entries: [{ version: 1, episodes: "1-12" }, { version: 2, episodes: null }],
  });
  const show = (id: number, romaji: string, themes: unknown[]) => ({ id, title: { romaji }, year: 2010, resources: { nodes: [{ externalId: id + 7, site: "MAL" }, { externalId: id + 100, site: "ANILIST" }] }, themes: themes });

  it("lists the show and its other seasons once each, with versions", async () => {
    const first = show(1, "Show", [theme("OP1", "Song"), theme("ED1", null)]);
    const found = { ...first, series: { nodes: [{ anime: { nodes: [first, show(2, "Show 2", [theme("OP1", "Other")])] } }] } };
    fetch.mockResolvedValue(Response.json({ data: { filterAnimeByExternalSite: [found] } }));
    const shows = await fetchSeriesThemesByAniListIds([101]);
    expect(shows.map((entry) => entry.title)).toEqual(["Show", "Show 2"]);
    expect(shows[0]).toEqual({
      aniListIds: [101],
      title: "Show",
      year: 2010,
      themes: [{ slot: "OP1", titles: ["Song"], artist: "Artist", versions: [{ version: 1, episodes: "1-12" }, { version: 2, episodes: null }] }],
    });
  });

  it("names a group once, however many of its members are credited", async () => {
    const sung = theme("OP1", "Aozora Jumping Heart");
    const credit = (main: string, role = "Performance") => ({ role, artist: { name: { main } } });
    sung.song!.staff = [credit("Composer", "Composition"), ...["Aqours", "Aqours", "Guest", "Aqours"].map((main) => credit(main))];
    fetch.mockResolvedValue(Response.json({ data: { filterAnimeByExternalSite: [{ ...show(3, "Sunshine", [sung]), series: { nodes: [] } }] } }));
    expect((await fetchSeriesThemesByAniListIds([103]))[0]!.themes[0]!.artist).toBe("Aqours, Guest");
  });

  it("returns nothing for a show it does not have", async () => {
    fetch.mockResolvedValue(Response.json({ data: { filterAnimeByExternalSite: [] } }));
    expect(await fetchSeriesThemesByAniListIds([102])).toEqual([]);
  });
});

describe("AnimeThemes theme versions", () => {
  it("lists each version with its own clip", async () => {
    const entry = (version: number | null, link: string) => ({ version, videos: { nodes: [{ link, audio: { link: `${link}.ogg` } }] } });
    const theme = {
      id: 5,
      slug: "OP1",
      song: { title: { romaji: "Song", native: null }, staff: [{ role: "Performance", artist: { name: { main: "Artist" } } }] },
      entries: [entry(null, "a"), entry(2, "b")],
    };
    fetch.mockResolvedValue(Response.json({ data: { filterAnimeByExternalSite: [{ id: 1, title: { romaji: "Show", english: null }, themes: [theme] }] } }));
    const show = await fetchThemeVersionsByAniListId(301);
    expect(show?.titleRomaji).toBe("Show");
    expect(show?.themes.map(({ version, videoUrl, audioUrl }) => [version, videoUrl, audioUrl])).toEqual([[1, "a", "a.ogg"], [2, "b", "b.ogg"]]);
  });
});

describe("AnimeThemes artist and song searches", () => {
  const anime = { id: 521, title: { romaji: "Show" }, resources: { nodes: [{ externalId: 9, site: "MAL" }, { externalId: 1, site: "ANILIST" }] } };
  const theme = (id: number, slug: string) => ({ id, slug, type: slug.slice(0, 2), anime, entries: [{ videos: { nodes: [{ link: "clip.webm", audio: { link: "clip.ogg" } }] } }] });
  const title = { romaji: "Song", native: null };

  it("finds artists by name", async () => {
    fetch.mockResolvedValue(Response.json({ data: { search: { artists: { data: [{ id: 7, slug: "band", name: { main: "Band" } }] } } } }));
    expect(await searchArtistsOnAnimeThemes("band")).toEqual([{ id: 7, name: "Band", slug: "band" }]);
  });

  it("lists what an artist performed once each, with the show's AniList id", async () => {
    const performed = { role: "Performance", song: { title, themes: [theme(5, "OP1"), theme(6, "IN")] } };
    const songStaff = [performed, performed, { role: "Composition", song: { title, themes: [theme(8, "ED1")] } }];
    fetch.mockResolvedValue(Response.json({ data: { artist: { name: { main: "Band" }, songStaff } } }));
    const result = await fetchArtistThemesBySlug("band");
    expect(result!.entries).toHaveLength(1);
    expect(result!.entries[0]).toMatchObject({ animethemesThemeId: 5, themeSlot: "OP1", animeAniListId: 1, videoUrl: "clip.webm", audioUrl: "clip.ogg" });
  });

  it("finds songs by title", async () => {
    const song = { title, staff: [{ role: "Performance", artist: { name: { main: "Band", native: null } } }], themes: [theme(5, "OP1"), theme(6, "IN")] };
    fetch.mockResolvedValue(Response.json({ data: { search: { songs: { data: [song] } } } }));
    const found = await searchSongsOnAnimeThemes("song");
    expect(found.map(({ themeSlot, artistName, animeAniListId }) => [themeSlot, artistName, animeAniListId])).toEqual([["OP1", "Band", 1]]);
  });
});

describe("rememberAnimeThemes", () => {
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
    const show = (id: number, aniListId: number) => ({ id, slug: `show_${id}`, resources: { nodes: [{ externalId: 2, site: "MAL" }, { externalId: aniListId, site: "ANILIST" }] }, themes: [] });
    fetch.mockResolvedValueOnce(Response.json({ data: { filterAnimeByExternalSite: [show(51, 1), show(53, 3)] } }));
    await rememberAnimeThemes([1, 2, 3]);
    expect(JSON.parse(fetch.mock.calls[0]![1].body).variables).toEqual({ anilistId: [1, 2, 3] });
    expect(await fetchAnimeThemesByAniListId(1)).toMatchObject({ animethemesId: 51 });
    expect(await fetchAnimeThemesByAniListId(2)).toBeNull();
    expect(await fetchAnimeThemesByAniListId(3)).toMatchObject({ animethemesId: 53 });
    await rememberAnimeThemes([1, 2, 3]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps nothing when the site is busy", async () => {
    fetch.mockResolvedValueOnce(new Response("", { status: 429 }));
    await expect(rememberAnimeThemes([1])).rejects.toMatchObject({ statusCode: 503 });
    expect(kept.size).toBe(0);
  });
});
