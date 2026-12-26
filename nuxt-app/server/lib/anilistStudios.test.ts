import { beforeEach, describe, expect, it, vi } from "vitest";

const requestAniList = vi.fn();
vi.mock("./anilist.ts", () => ({ requestAniList: (...args: unknown[]) => requestAniList(...args) }));
const { fetchStudioShowIds, parseStudioPages } = await import("./anilistStudios.ts");

const studio = (name: string, ids: number[], hasMore = false) => ({
  name,
  ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`p${i}`, { pageInfo: { hasNextPage: hasMore }, nodes: i === 0 ? ids.map((id) => ({ id })) : [] }])),
});
const answer = (...studios: unknown[]) => ({ Page: { studios } });

describe("parseStudioPages", () => {
  it("takes only the studio with exactly this name, ignoring case", () => {
    expect(parseStudioPages(answer(studio("Shaft", [1, 2]), studio("Shaft Digital", [3])), "SHAFT")).toEqual({ ids: [1, 2], hasMore: false });
    expect(parseStudioPages(answer(studio("Shaft Digital", [3])), "Shaft")).toEqual({ ids: [], hasMore: false });
  });

  it("rejects an answer of another shape", () => {
    expect(() => parseStudioPages(null, "Shaft")).toThrow();
    expect(() => parseStudioPages(answer({ name: "Shaft" }), "Shaft")).toThrow();
  });
});

describe("fetchStudioShowIds", () => {
  beforeEach(() => {
    requestAniList.mockReset();
  });

  it("keeps asking while more pages follow", async () => {
    const answers = [answer(studio("Toei Animation", [1, 2], true)), answer(studio("Toei Animation", [2, 3]))];
    requestAniList.mockImplementation(async (_query, _variables, parse) => parse(answers.shift()));
    expect(await fetchStudioShowIds("Toei Animation")).toEqual([1, 2, 3]);
    expect(requestAniList.mock.calls[1]![0]).toContain("page: 9,");
  });
});
