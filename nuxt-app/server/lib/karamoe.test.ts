import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProviderUnavailableError } from "./graphql.ts";
import { downloadKaramoeAss, karamoeLyricsUrl, karamoeSearchUrl, searchKaramoe, searchKaramoeTitles } from "./karamoe.ts";

vi.mock("../utils/networkMode.ts", () => ({ assertOnline: () => {} }));

const searchReply = JSON.parse(readFileSync(fileURLToPath(new URL("./fixtures/karamoe-search.json", import.meta.url)), "utf8"));
const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("searchKaramoe", () => {
  it("maps a saved search reply", async () => {
    fetchMock.mockResolvedValueOnce(Response.json(searchReply));
    const records = await searchKaramoe("kimetsu");
    expect(records).toHaveLength(12);
    expect(records.find((record) => record.kid.startsWith("bd6c9fed"))).toEqual({
      kid: "bd6c9fed-ae4a-4eef-8e7b-47e4097f45ef",
      titles: ["紅蓮華", "Gurenge"],
      songTypes: ["OP"],
      aniListIds: [101922],
      singers: ["LiSA"],
      durationSec: 91,
      lyricsFile: "bd6c9fed-ae4a-4eef-8e7b-47e4097f45ef.ass",
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(karamoeSearchUrl("kimetsu"));
    expect(url).toBe("https://kara.moe/api/karas/search?filter=kimetsu&size=20");
    expect(init.headers["user-agent"]).toMatch(/GAQ-SRS/);
  });

  it("skips malformed entries and fills missing fields", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        content: [
          null,
          { titles: { qro: "No kid" } },
          {
            kid: "k1",
            titles: { qro: "A", eng: 5 },
            anilist_ids: ["12", "x", -1],
            songtypes: "OP",
            lyrics_infos: [
              { default: false, filename: "other.ass" },
              { default: true, filename: "../evil.ass" },
            ],
          },
        ],
      }),
    );
    await expect(searchKaramoe("a")).resolves.toEqual([
      { kid: "k1", titles: ["A"], songTypes: [], aniListIds: [12], singers: [], durationSec: null, lyricsFile: "other.ass" },
    ]);
  });

  it("returns nothing for a body without content or a 404", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ message: "?" }));
    await expect(searchKaramoe("a")).resolves.toEqual([]);
    fetchMock.mockResolvedValueOnce(new Response("", { status: 404 }));
    await expect(searchKaramoe("a")).resolves.toEqual([]);
  });

  it("reports a network failure, a server error or bad JSON as unavailable", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(searchKaramoe("a")).rejects.toBeInstanceOf(ProviderUnavailableError);
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));
    await expect(searchKaramoe("a")).rejects.toBeInstanceOf(ProviderUnavailableError);
    fetchMock.mockResolvedValueOnce(new Response("not json"));
    await expect(searchKaramoe("a")).rejects.toBeInstanceOf(ProviderUnavailableError);
  });
});

describe("searchKaramoeTitles", () => {
  it("searches each distinct title once and merges by kid", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ content: [{ kid: "a" }, { kid: "b" }] }))
      .mockResolvedValueOnce(Response.json({ content: [{ kid: "b" }, { kid: "c" }] }));
    const records = await searchKaramoeTitles(["Gurenge", " Gurenge ", "紅蓮華", ""]);
    expect(records.map((record) => record.kid)).toEqual(["a", "b", "c"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("downloadKaramoeAss", () => {
  it("downloads the file as text", async () => {
    fetchMock.mockResolvedValueOnce(new Response("[Events]"));
    await expect(downloadKaramoeAss("bd6c9fed.ass")).resolves.toBe("[Events]");
    expect(fetchMock.mock.calls[0]![0]).toBe(karamoeLyricsUrl("bd6c9fed.ass"));
    expect(karamoeLyricsUrl("bd6c9fed.ass")).toBe("https://kara.moe/downloads/lyrics/bd6c9fed.ass");
  });

  it("gives null for a 404 and throws for a server error", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 404 }));
    await expect(downloadKaramoeAss("gone.ass")).resolves.toBeNull();
    fetchMock.mockResolvedValueOnce(new Response("", { status: 503 }));
    await expect(downloadKaramoeAss("x.ass")).rejects.toBeInstanceOf(ProviderUnavailableError);
  });
});
