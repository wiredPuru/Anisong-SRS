import { beforeEach, expect, it, vi } from "vitest";
import { loadSeriesShows } from "./partyThemeHistoryLoad.ts";
import { getThemeHistory, parseThemeHistoryQuery } from "./themeHistory.ts";

vi.mock("./partyThemeHistoryLoad.ts", () => ({ loadSeriesShows: vi.fn() }));
vi.mock("./themeHistoryPick.ts", () => ({ markLibrary: (shows: unknown) => shows }));
const load = vi.mocked(loadSeriesShows);

const lookup = (aniListId: number, complete: boolean) => ({
  complete,
  names: [],
  shows: [{ aniListIds: [aniListId], title: "Show", year: 2020, themes: [
    { slot: "ED1", titles: ["End"], artist: "B", versions: [] },
    { slot: "OP1", titles: ["Start"], artist: "A", versions: [] },
  ] }],
});
const song = (aniListId: number) => ({ aniListId, animeTitle: "Show", songTitle: "End", artistName: "B", themeSlot: "ED1" });

beforeEach(() => load.mockReset());

it("lists the show with the song playing marked, sharing one lookup between two requests", async () => {
  load.mockResolvedValue(lookup(1, true));
  const [first] = await Promise.all([getThemeHistory(song(1)), getThemeHistory(song(1))]);
  expect(first.shows[0]!.themes.map((theme) => [theme.slot, theme.match])).toEqual([["OP1", null], ["ED1", "playing"]]);
  expect(load).toHaveBeenCalledTimes(1);
});

it("asks the sites again only when told to, and after a failure", async () => {
  load.mockRejectedValueOnce(new Error("down")).mockResolvedValue(lookup(2, false));
  await expect(getThemeHistory(song(2))).rejects.toThrow("down");
  expect((await getThemeHistory(song(2))).complete).toBe(false);
  await getThemeHistory(song(2), true);
  expect(load.mock.calls.map(([, again]) => again)).toEqual([false, false, true]);
});

it("needs a show and a song", () => {
  const query = { aniListId: "5", animeTitle: "A", songTitle: "S", artistName: "X", themeSlot: "OP1" };
  expect(parseThemeHistoryQuery(query)).toEqual({ ...query, aniListId: 5 });
  for (const bad of [{ aniListId: "0" }, { aniListId: ["1", "2"] }, { songTitle: "" }, { themeSlot: undefined }]) {
    expect(parseThemeHistoryQuery({ ...query, ...bad })).toHaveProperty("error");
  }
});
