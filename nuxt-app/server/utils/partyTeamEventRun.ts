import type { PartyQueueItem } from "./partyGame.ts";
import { findLootSongs } from "./partyLootSongs.ts";
import { endlessSongChoices, getPartyState, runTeamEvent } from "./partyStore.ts";
import { drawTeams, funTeamNames, type TeamDraw } from "./partyTeamDraw.ts";
import { categoryLabel, findTeamSongs, type TeamEventSetup } from "./partyTeamSongs.ts";

let songs: { event: number; items: PartyQueueItem[] } | null = null;
let naming: ReturnType<typeof setTimeout> | null = null;
/** Who played together last time, and what, so the next event is different. */
let last: { teams: number[][]; label: string | null } = { teams: [], label: null };

function draw(perTeam: number, not?: number[][]): TeamDraw {
  // A phone that is not connected takes its place when it comes back.
  const players = getPartyState().scoreboard.players.filter((p) => !p.phone || p.connected);
  if (players.length < 2) return [];
  const teams = drawTeams(players, perTeam, { last: last.teams, not });
  const names = funTeamNames(teams.length);
  return teams.map((members, n) => ({ name: names[n]!, members }));
}

function currentTeams(): number[][] {
  const { players, teams } = getPartyState().scoreboard;
  return teams.map(({ id }) => players.filter((p) => p.teamId === id).map((p) => p.id));
}

function scheduleNaming(): void {
  if (naming) clearTimeout(naming);
  const until = getPartyState().teamEvent?.namingUntil ?? null;
  naming = until === null ? null : setTimeout(() => runTeamEvent({ type: "teamNamingOver" }), Math.max(0, until - Date.now()));
}

export type TeamEventProblem = { error: string } | null;

/** Draws the teams, shows them, and starts looking for the songs. */
export function openTeamEvent(setup: TeamEventSetup): TeamEventProblem {
  const { teamEvent, loot, summaryVisible } = getPartyState();
  if (teamEvent) return { error: "A team event is already open." };
  if (loot) return { error: "Close the looting box first." };
  if (summaryVisible) return { error: "The game is over. Keep playing or start a new game first." };
  const teams = draw(setup.perTeam);
  if (!teams.length) return { error: "A team event needs at least 2 players." };
  const label = setup.category ? categoryLabel(setup.category) : "";
  runTeamEvent({ type: "teamEventOpen", label, perTeam: setup.perTeam, wanted: setup.songs, teams });
  scheduleNaming();
  void findSongs(getPartyState().teamEvent!.id, label, setup);
  return null;
}

async function findSongs(event: number, label: string, setup: TeamEventSetup): Promise<void> {
  const wanted = () => getPartyState().teamEvent?.id === event;
  const tell = (found: number, more: { label?: string; ready?: boolean; error?: string | null } = {}) =>
    runTeamEvent({ type: "teamEventSongs", label, found, ready: false, error: null, ...more });
  try {
    const found = await findTeamSongs(
      setup,
      endlessSongChoices(),
      async (wantedSongs, onFound) => (await findLootSongs(wantedSongs, onFound)).songs,
      (total) => {
        if (wanted()) tell(total);
        return wanted();
      },
      { lastLabel: last.label },
    );
    if (!wanted()) return;
    if (!found) return void tell(0, { ready: true, error: `No surprise category has ${setup.songs} songs. Ask for fewer, or pick a category.` });
    songs = { event, items: found.songs };
    tell(found.songs.length, { label: categoryLabel(found.category), ready: true, error: found.songs.length ? null : "No songs match this category." });
  } catch (cause) {
    console.warn("Team event songs:", cause);
    if (wanted()) tell(0, { ready: true, error: cause instanceof Error && cause.message ? cause.message : "The songs could not be found." });
  }
}

export function reshuffleTeams(): boolean {
  const event = getPartyState().teamEvent;
  if (event?.phase !== "intro") return false;
  const changed = runTeamEvent({ type: "teamEventTeams", teams: draw(event.perTeam, currentTeams()) });
  scheduleNaming();
  return changed;
}

/** Plays the songs found; false while there are none. */
export function startTeamEvent(): boolean {
  const event = getPartyState().teamEvent;
  if (event?.phase !== "intro" || !event.songs.ready || songs?.event !== event.id || !songs.items.length) return false;
  const { items } = songs;
  songs = null;
  last = { teams: currentTeams(), label: event.label };
  return runTeamEvent({ type: "teamEventBegin" }, items);
}

/** A captain's name for their team; false when it is not theirs to give, or another team has it. */
export function nameOwnTeam(playerId: number, name: string): boolean {
  return runTeamEvent({ type: "teamName", playerId, name });
}
