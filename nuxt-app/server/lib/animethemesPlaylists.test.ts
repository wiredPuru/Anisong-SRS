import { afterEach, expect, it, vi } from "vitest";
import { fetchPlaylistThemes, parsePlaylistPage } from "./animethemesPlaylists.ts";

const entry = (id: number, title: string) => ({ animetheme: { id, anime: { resources: { nodes: [{ externalId: id + 100 }] } }, song: { title: { romaji: title, native: null } } } });
const page = (lastPage: number, ...data: object[]) => Response.json({ data: { animethemeentryPagination: { paginatorInfo: { lastPage }, data } } });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("reads every page, waits out a refusal, and keeps one entry per theme", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(page(2, entry(1, "One"), entry(1, "One")))
    .mockResolvedValueOnce(new Response("", { status: 429 }))
    .mockResolvedValueOnce(page(2, entry(2, "Two")));
  vi.stubGlobal("fetch", fetchMock);
  const themes = fetchPlaylistThemes(20);
  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0));
  await vi.advanceTimersByTimeAsync(3000);
  expect(await themes).toEqual([
    { themeId: 1, aniListIds: [101], titles: ["One"] },
    { themeId: 2, aniListIds: [102], titles: ["Two"] },
  ]);
});

it("refuses an answer of the wrong shape and skips incomplete entries", () => {
  expect(() => parsePlaylistPage({})).toThrow();
  const data = { animethemeentryPagination: { paginatorInfo: { lastPage: 1 }, data: [null, { animetheme: { id: 3, anime: null, song: null } }] } };
  expect(parsePlaylistPage(data).themes).toEqual([{ themeId: 3, aniListIds: [], titles: [] }]);
});
