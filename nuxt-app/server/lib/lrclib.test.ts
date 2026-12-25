import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProviderUnavailableError } from "./graphql.ts";
import { getLrclibRecord, lrclibSearchUrl, searchLrclib, searchSongLyrics } from "./lrclib.ts";

vi.mock("../utils/networkMode.ts", () => ({ assertOnline: () => {} }));

const fetchMock = vi.fn();

function record(id: number, trackName = "紅蓮華") {
  return {
    id,
    trackName,
    artistName: "LiSA",
    duration: 238,
    instrumental: false,
    plainLyrics: "強く",
    syncedLyrics: "[00:01.00] 強く",
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("searchLrclib", () => {
  it("queries by track and artist with the app's user agent", async () => {
    fetchMock.mockResolvedValueOnce(Response.json([record(1)]));
    await expect(searchLrclib("紅蓮華", "LiSA")).resolves.toEqual([record(1)]);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(lrclibSearchUrl("紅蓮華", "LiSA"));
    expect(url).toBe("https://lrclib.net/api/search?track_name=%E7%B4%85%E8%93%AE%E8%8F%AF&artist_name=LiSA");
    expect(init.headers["user-agent"]).toMatch(/GAQ-SRS/);
  });

  it("drops malformed entries and fills optional fields", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json([null, { id: "x", trackName: "a" }, { id: 2, trackName: "Gurenge", syncedLyrics: 5 }]),
    );
    await expect(searchLrclib("Gurenge", "LiSA")).resolves.toEqual([
      {
        id: 2,
        trackName: "Gurenge",
        artistName: "",
        duration: 0,
        instrumental: false,
        plainLyrics: null,
        syncedLyrics: null,
      },
    ]);
  });

  it("returns nothing for a non-array body or a 404", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ message: "?" }));
    await expect(searchLrclib("a", "b")).resolves.toEqual([]);
    fetchMock.mockResolvedValueOnce(new Response("", { status: 404 }));
    await expect(searchLrclib("a", "b")).resolves.toEqual([]);
  });

  it("reports network errors, rate limits, server errors, and bad JSON as unavailable", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(searchLrclib("a", "b")).rejects.toBeInstanceOf(ProviderUnavailableError);
    fetchMock.mockResolvedValueOnce(new Response("", { status: 429 }));
    await expect(searchLrclib("a", "b")).rejects.toBeInstanceOf(ProviderUnavailableError);
    fetchMock.mockResolvedValueOnce(new Response("", { status: 502 }));
    await expect(searchLrclib("a", "b")).rejects.toBeInstanceOf(ProviderUnavailableError);
    fetchMock.mockResolvedValueOnce(new Response("not json", { status: 200 }));
    await expect(searchLrclib("a", "b")).rejects.toBeInstanceOf(ProviderUnavailableError);
  });
});

describe("searchSongLyrics", () => {
  it("searches each distinct title and merges results by id in order", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json([record(1, "Gurenge"), record(2, "Gurenge")]))
      .mockResolvedValueOnce(Response.json([record(2), record(3)]));
    const merged = await searchSongLyrics(["Gurenge", " ", "紅蓮華", "Gurenge "], "LiSA");
    expect(merged.map((entry) => entry.id)).toEqual([1, 2, 3]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("makes no request without a usable title", async () => {
    await expect(searchSongLyrics(["", "  "], "LiSA")).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("getLrclibRecord", () => {
  it("fetches one version by id", async () => {
    fetchMock.mockResolvedValueOnce(Response.json(record(42)));
    await expect(getLrclibRecord(42)).resolves.toEqual(record(42));
    expect(fetchMock.mock.calls[0]![0]).toBe("https://lrclib.net/api/get/42");
  });

  it("returns null for an unknown id or a malformed body", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 404 }));
    await expect(getLrclibRecord(1)).resolves.toBeNull();
    fetchMock.mockResolvedValueOnce(Response.json({ message: "?" }));
    await expect(getLrclibRecord(1)).resolves.toBeNull();
  });

  it("reports server errors as unavailable", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));
    await expect(getLrclibRecord(1)).rejects.toBeInstanceOf(ProviderUnavailableError);
  });
});
