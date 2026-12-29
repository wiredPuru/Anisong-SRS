import { describe, expect, it } from "vitest";
import { TEAM_NAMING_MS } from "../../server/utils/partyTeamEvent.ts";
import { SURPRISES } from "../../server/utils/partyTeamSongs.ts";
import { CATEGORY_PICKS, categoryFromKey, categoryKey, eventTitle, parseStoredSetup, serializeSetup, shuffledSeats, winnerHeading, type TeamEventTeam } from "./partyTeamEvent";

describe("the setup", () => {
  it("comes back as it was saved, and falls back when it cannot be read", () => {
    const setup = { category: { kind: "tag" as const, name: "Time: Skip" }, songs: 7, perTeam: 3 };
    expect(parseStoredSetup(serializeSetup(setup))).toEqual(setup);
    expect(parseStoredSetup(serializeSetup({ ...setup, category: null })).category).toBeNull();
    for (const raw of [null, "", "nope", "null"]) expect(parseStoredSetup(raw)).toEqual({ category: null, songs: 10, perTeam: 2 });
    expect(parseStoredSetup('{"category":4,"songs":900,"perTeam":1}')).toEqual({ category: null, songs: 50, perTeam: 2 });
  });

  it("offers every surprise category", () => {
    expect(CATEGORY_PICKS.map(categoryKey).sort()).toEqual(SURPRISES.map(categoryKey).sort());
    for (const pick of CATEGORY_PICKS) expect(categoryFromKey(categoryKey(pick))).toEqual(pick);
  });
});

it("titles the event by what was found once that is known", () => {
  expect(eventTitle({ label: "Isekai", songs: { wanted: 10, found: 3, ready: false } })).toBe("Isekai, 10 songs");
  expect(eventTitle({ label: "Isekai", songs: { wanted: 10, found: 1, ready: true } })).toBe("Isekai, 1 song");
  expect(eventTitle({ label: "", songs: { wanted: 10, found: 0, ready: false } })).toBe("Surprise category, 10 songs");
});

it("names a win, a tie and a round without points", () => {
  expect([[true, false], [true, true], [false, false]].map((won) => winnerHeading(won.map((w) => ({ won: w }))))).toEqual(["The winning team", "It's a tie", "Nobody scored"]);
});

it("shuffles people between seats without losing anyone", () => {
  const team = (id: number, ids: number[]) => ({ id, name: `T${id}`, color: 0, score: 0, captain: null, won: false, members: ids.map((m) => ({ id: m, name: `P${m}` })) }) as TeamEventTeam;
  const seated = shuffledSeats([team(1, [1, 2]), team(2, [3, 4, 5])], () => 0);
  expect(seated.map(({ members }) => members.length)).toEqual([2, 3]);
  expect(seated.flatMap(({ members }) => members.map(({ id }) => id)).sort()).toEqual([1, 2, 3, 4, 5]);
  expect(seated[0]!.members.map(({ id }) => id)).not.toEqual([1, 2]);
});

it("gives captains 15 seconds", () => expect(TEAM_NAMING_MS).toBe(15_000));
