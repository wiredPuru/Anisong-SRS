import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { applyPartyCommand, initialPartyState, type PartyCommand, type PartyGameState, type PartyInternalCommand, type PartyQueueItem } from "./partyGame.ts";

const game = vi.hoisted(() => ({ state: null as unknown }));
const finds = vi.hoisted(() => [] as { give: (songs: unknown[]) => void; fail: (error: Error) => void }[]);
const state = () => game.state as PartyGameState;

vi.mock("./partyStore.ts", () => ({
  getPartyState: () => game.state,
  runTeamEvent: (command: PartyCommand | PartyInternalCommand, loaded?: PartyQueueItem[]) => {
    const before = game.state;
    game.state = applyPartyCommand(before as PartyGameState, command, { loaded });
    return game.state !== before;
  },
  endlessSongChoices: () => ({ difficulties: null, downloadedOnly: false, outsideLibrary: false, popularity: "any", deckId: null, filters: null }),
}));
vi.mock("./partyLootSongs.ts", () => ({ findLootSongs: () => new Promise((give, fail) => finds.push({ give: (songs) => give({ songs, titles: [] }), fail })) }));

const { nameOwnTeam, openTeamEvent, reshuffleTeams, startTeamEvent } = await import("./partyTeamEventRun.ts");

const SETUP = { category: { kind: "genre" as const, name: "Music" }, songs: 3, perTeam: 2 };
const item = (n: number) => ({ token: `t${n}`, cardId: n, answer: {}, clip: { kind: "video", source: { type: "local", path: "a.webm" } } }) as PartyQueueItem;
const groups = () => state().scoreboard.teams.map(({ id }) => state().scoreboard.players.filter((p) => p.teamId === id).map((p) => p.id).join("+")).sort().join(" ");

beforeEach(() => {
  vi.useFakeTimers();
  let fresh = initialPartyState();
  for (const name of ["Mika", "Ren", "Yui", "Aoi", "Away"]) fresh = applyPartyCommand(fresh, { type: "playerJoin", name, claimId: null });
  for (const id of [1, 2, 3, 4]) fresh = applyPartyCommand(fresh, { type: "playerConnection", id, connected: true });
  game.state = fresh;
});
afterEach(() => vi.useRealTimers());

it("draws connected players, waits for the songs, and starts with as many as there are", async () => {
  expect(openTeamEvent(SETUP)).toBeNull();
  expect(state().scoreboard.players.map((p) => p.teamId !== null)).toEqual([true, true, true, true, false]);
  expect(startTeamEvent()).toBe(false);
  finds.at(-1)!.give([item(1), item(2)]);
  await vi.advanceTimersByTimeAsync(0);
  expect(state().teamEvent).toMatchObject({ label: "Music", songs: { wanted: 3, found: 2, ready: true, error: null } });
  expect(openTeamEvent(SETUP)).toHaveProperty("error");
  expect(startTeamEvent()).toBe(true);
  expect(state()).toMatchObject({ index: 0, playing: true, teamEvent: { phase: "playing" } });
  expect(startTeamEvent()).toBe(false);
});

it("changes the teams on a reshuffle, and again for the next event", async () => {
  openTeamEvent(SETUP);
  const first = groups();
  expect(reshuffleTeams()).toBe(true);
  expect(groups()).not.toBe(first);
  finds.at(-1)!.give([item(1)]);
  await vi.advanceTimersByTimeAsync(0);
  startTeamEvent();
  const played = groups();
  for (const op of ["end", "continue", "continue"] as const) game.state = applyPartyCommand(state(), { type: "teamEvent", op });
  game.state = applyPartyCommand(state(), { type: "summary", visible: false });
  expect(openTeamEvent(SETUP)).toBeNull();
  expect(groups()).not.toBe(played);
});

it("closes the naming after its time", async () => {
  openTeamEvent(SETUP);
  const [captain, other] = Object.values(state().teamEvent!.captains);
  expect(nameOwnTeam(captain!, "First")).toBe(true);
  await vi.advanceTimersByTimeAsync(19_000);
  expect(state().teamEvent!.namingUntil).toBeNull();
  expect(nameOwnTeam(other!, "Late")).toBe(false);
});

it("says why there are no songs, and drops a search the host called off", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  openTeamEvent(SETUP);
  const late = finds.at(-1)!;
  game.state = applyPartyCommand(state(), { type: "teamEvent", op: "end" });
  openTeamEvent(SETUP);
  late.give([item(9)]);
  await vi.advanceTimersByTimeAsync(0);
  expect(state().teamEvent!.songs).toMatchObject({ ready: false, found: 0 });
  finds.at(-1)!.fail(new Error("Offline mode is on"));
  await vi.advanceTimersByTimeAsync(0);
  expect(state().teamEvent!.songs).toMatchObject({ ready: true, error: "Offline mode is on" });
  expect(startTeamEvent()).toBe(false);
});

it("needs two players", () => {
  game.state = initialPartyState();
  expect(openTeamEvent(SETUP)).toEqual({ error: "A team event needs at least 2 players." });
});
