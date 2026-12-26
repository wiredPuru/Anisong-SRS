import { describe, expect, it } from "vitest";
import { fetchShowPage, parseShowPage } from "./anilistShows.ts";

describe("parseShowPage", () => {
  it("reads a show, falling back to the start year, and skips malformed entries", () => {
    const media = [
      { id: 1, idMal: null, popularity: 10, season: "FALL", seasonYear: null, startDate: { year: 2009 }, format: "OVA", averageScore: null, genres: ["Comedy"], tags: [{ name: "Band", rank: 80 }, { name: "x" }] },
      { idMal: 2 },
    ];
    expect(parseShowPage({ Page: { pageInfo: { hasNextPage: true }, media } })).toEqual({
      hasNextPage: true,
      shows: [{ aniListId: 1, malId: null, popularity: 10, year: 2009, season: "FALL", format: "OVA", averageScore: null, genres: ["Comedy"], tags: [{ name: "Band", rank: 80 }] }],
    });
  });

  it("rejects an answer that is not a page", () => {
    expect(() => parseShowPage(null)).toThrow();
    expect(() => parseShowPage({ Page: {} })).toThrow();
  });
});

describe("fetchShowPage", () => {
  it("answers an empty id set without asking AniList", async () => {
    const filters = {} as Parameters<typeof fetchShowPage>[0];
    const bounds = { min: null, max: null };
    expect(await fetchShowPage(filters, bounds, 1, { aniListIds: [], malIds: null })).toEqual({ shows: [], hasNextPage: false });
    expect(await fetchShowPage(filters, bounds, 1, { aniListIds: null, malIds: [] })).toEqual({ shows: [], hasNextPage: false });
  });
});
