import { afterEach, expect, it, vi } from "vitest";
import { fetchPlaylistThemes, parsePlaylistPage } from "./animethemesPlaylists.ts";

const entry = (id: number, title: string, tracksCount = 20) => ({
  tracksCount,
  theme: { id, type: "OP", anime: { resources: { nodes: [{ externalId: id, site: "MAL" }, { externalId: id + 100, site: "ANILIST" }] } }, song: { title: { romaji: title, native: null } } },
});
const list = (endCursor: string | null, ...nodes: unknown[]) => ({ mostPopularEntries: { pageInfo: { hasNextPage: endCursor !== null, endCursor }, nodes } });
const page = (endCursor: string | null, ...nodes: unknown[]) => Response.json({ data: list(endCursor, ...nodes) });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("reads every page, waits out a refusal, and keeps one entry per theme", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(page("next", entry(1, "One"), entry(1, "One")))
    .mockResolvedValueOnce(new Response("", { status: 429 }))
    .mockResolvedValueOnce(page("more", entry(2, "Two"), entry(3, "Too few", 19)));
  vi.stubGlobal("fetch", fetchMock);
  const themes = fetchPlaylistThemes(20);
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0));
  await vi.advanceTimersByTimeAsync(3000);
  const found = await themes;
  expect(JSON.parse(fetchMock.mock.calls[2]![1].body).variables.after).toBe("next");
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(found).toEqual([
    { themeId: 1, aniListIds: [101], titles: ["One"] },
    { themeId: 2, aniListIds: [102], titles: ["Two"] },
  ]);
});

it("refuses an answer of the wrong shape and skips incomplete entries and inserts", () => {
  expect(() => parsePlaylistPage({}, 20)).toThrow();
  const insert = entry(4, "Insert");
  insert.theme.type = "IN";
  const data = list(null, { tracksCount: 30, theme: null }, { tracksCount: 30, theme: { id: 3, anime: null, song: null } }, insert);
  expect(parsePlaylistPage(data, 20)).toEqual({ themes: [{ themeId: 3, aniListIds: [], titles: [] }], next: null });
});
