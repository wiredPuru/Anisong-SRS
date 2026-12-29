import type { PartyMarks, PartyPlayer, PartyQueueItem, PartyTeam } from "./partyGame.ts";
import type { PartyMark } from "./partyPoints.ts";

/** Getting teams together, playing the songs, who won, then everyone's points going up. */
export type TeamEventPhase = "intro" | "playing" | "winner" | "scores";

/** Points a team got at once, with everyone they counted for, so taking them back reaches exactly those. */
export interface TeamAward {
  token: string;
  teamId: number;
  /** Null for points given without saying what for. */
  mark: PartyMark | null;
  points: number;
  members: number[];
}

/** How finding the songs is going. `found` can stay below `wanted` when the category runs out. */
export interface TeamEventSongs {
  wanted: number;
  found: number;
  ready: boolean;
  error: string | null;
}

/** How long a captain has to name their team. */
export const TEAM_NAMING_MS = 15_000;
/** Before that, the TV shuffles everyone into their teams. */
export const TEAM_DRAW_MS = 4_000;

/** One player's main score before and after their team's points were added. */
export interface TeamEventResult {
  id: number;
  name: string;
  teamId: number;
  before: number;
  earned: number;
  after: number;
}

/**
 * A few songs of one category, played in teams. While it runs, the scoreboard's
 * teams are the event's and players' own scores stand still. Its songs are the
 * queue items carrying its id, ahead of whatever was already waiting.
 */
export interface PartyTeamEvent {
  id: number;
  phase: TeamEventPhase;
  /** The category; empty while a surprise is still being picked. */
  label: string;
  /** People per team, for a reshuffle. */
  perTeam: number;
  songs: TeamEventSongs;
  /** Who still gets to name their team, by team id. */
  captains: Record<number, number>;
  namingUntil: number | null;
  /** When the TV is done shuffling; new with every draw. */
  drawUntil: number;
  awards: TeamAward[];
  /** Set once the points are paid out. */
  results: TeamEventResult[] | null;
  /** What the event changes, to be put back after it. */
  before: { buzzerEnabled: boolean; typingEnabled: boolean; playing: boolean; teams: PartyTeam[]; teamOf: Record<number, number> };
}

/** What changed: the awards now, and the points each player gains or loses by it. */
export interface TeamAwardChange {
  awards: TeamAward[];
  gains: [playerId: number, points: number][];
}

export function teamScore(event: PartyTeamEvent, teamId: number): number {
  return event.awards.reduce((sum, award) => (award.teamId === teamId ? sum + award.points : sum), 0);
}

/** Points waiting to be added to a player's own score; none once they have been. */
export function teamEventEarned(event: PartyTeamEvent | null, playerId: number): number {
  if (!event || event.results) return 0;
  return event.awards.reduce((sum, award) => (award.members.includes(playerId) ? sum + award.points : sum), 0);
}

const gainsOf = (members: number[], points: number): TeamAwardChange["gains"] => (points ? members.map((id) => [id, points]) : []);

/** Marks a team right for one thing on a song, or takes that back. It counts once, whoever of the team is marked. */
export function markTeam(event: PartyTeamEvent, award: TeamAward, on: boolean): TeamAwardChange | null {
  const held = event.awards.find(({ token, teamId, mark }) => token === award.token && teamId === award.teamId && mark === award.mark);
  if ((held !== undefined) === on) return null;
  if (!held) return { awards: [...event.awards, award], gains: gainsOf(award.members, award.points) };
  return { awards: event.awards.filter((other) => other !== held), gains: gainsOf(held.members, -held.points) };
}

/**
 * Gives a team plain points, or takes some off. What is taken off comes out of
 * the last plain points given first, from the players who got those.
 */
export function adjustTeam(event: PartyTeamEvent, award: TeamAward): TeamAwardChange {
  const awards = [...event.awards];
  const gains: TeamAwardChange["gains"] = [];
  let left = award.points;
  for (let at = awards.length - 1; at >= 0 && left < 0; at -= 1) {
    const given = awards[at]!;
    if (given.teamId !== award.teamId || given.mark !== null || given.points <= 0) continue;
    const taken = Math.min(given.points, -left);
    left += taken;
    gains.push(...gainsOf(given.members, -taken));
    if (taken === given.points) awards.splice(at, 1);
    else awards[at] = { ...given, points: given.points - taken };
  }
  if (left) {
    awards.push({ ...award, points: left });
    gains.push(...gainsOf(award.members, left));
  }
  return { awards, gains };
}

/** What each player got for a song's answers, as the scoreboard and the song log keep it. */
export function teamMarks(awards: TeamAward[], token: string): Record<number, PartyMarks> {
  const marks: Record<number, PartyMarks> = {};
  for (const award of awards) {
    if (award.token !== token || award.mark === null) continue;
    for (const id of award.members) marks[id] = { ...marks[id], [award.mark]: (marks[id]?.[award.mark] ?? 0) + award.points };
  }
  return marks;
}

const isCaptainMaterial = (p: PartyPlayer) => p.phone && p.connected;

/** A random phone in each team; a team without one keeps its made-up name. */
export function pickCaptains(teams: PartyTeam[], players: PartyPlayer[], random: () => number): Record<number, number> {
  return Object.fromEntries(
    teams.flatMap(({ id }) => {
      const able = players.filter((p) => p.teamId === id && isCaptainMaterial(p));
      return able.length ? [[id, able[Math.floor(random() * able.length)]!.id]] : [];
    }),
  );
}

/** Someone else of the team names it when its captain left or was moved. */
export function replaceCaptains(captains: Record<number, number>, players: PartyPlayer[]): Record<number, number> {
  return Object.fromEntries(
    Object.entries(captains).flatMap(([teamId, captain]) => {
      const able = players.filter((p) => p.teamId === Number(teamId) && isCaptainMaterial(p));
      const next = able.find(({ id }) => id === captain) ?? able[0];
      return next ? [[teamId, next.id]] : [];
    }),
  );
}

/** The team a newcomer goes to: the smallest, then the one furthest behind. */
export function smallestTeam(event: PartyTeamEvent, teams: PartyTeam[], players: PartyPlayer[]): number | null {
  const size = (id: number) => players.filter((p) => p.teamId === id).length;
  const [first] = [...teams].sort((a, b) => size(a.id) - size(b.id) || teamScore(event, a.id) - teamScore(event, b.id));
  return first?.id ?? null;
}

/** Every team on the best score; none when nobody got a point. */
export function winningTeams(event: PartyTeamEvent, teams: PartyTeam[]): number[] {
  const best = Math.max(0, ...teams.map(({ id }) => teamScore(event, id)));
  return best > 0 ? teams.filter(({ id }) => teamScore(event, id) === best).map(({ id }) => id) : [];
}

export function teamEventResults(event: PartyTeamEvent, players: PartyPlayer[]): TeamEventResult[] {
  return players
    .flatMap((p): TeamEventResult[] => {
      const earned = teamEventEarned(event, p.id);
      return p.teamId === null ? [] : [{ id: p.id, name: p.name, teamId: p.teamId, before: p.score, earned, after: p.score + earned }];
    })
    .sort((a, b) => b.after - a.after || a.name.localeCompare(b.name));
}

export interface TeamEventTeam {
  id: number;
  name: string;
  /** Its place in the event's list of colours. */
  color: number;
  score: number;
  members: { id: number; name: string }[];
  /** Who is choosing its name right now. */
  captain: string | null;
  won: boolean;
}

/** What every screen shows of the event. */
export interface TeamEventView {
  phase: TeamEventPhase;
  label: string;
  songs: Omit<TeamEventSongs, "error">;
  drawUntil: number;
  progress: { number: number; total: number } | null;
  teams: TeamEventTeam[];
  results: TeamEventResult[] | null;
}

export function teamEventView(event: PartyTeamEvent, teams: PartyTeam[], players: PartyPlayer[], queue: PartyQueueItem[], index: number): TeamEventView {
  const { wanted, found, ready } = event.songs;
  const winners = winningTeams(event, teams);
  return {
    phase: event.phase,
    label: event.label,
    songs: { wanted, found, ready },
    drawUntil: event.drawUntil,
    progress: teamEventProgress(event, queue, index),
    teams: teams.map(({ id, name }) => ({
      id,
      name,
      color: id - event.id,
      score: teamScore(event, id),
      members: players.filter((p) => p.teamId === id).map((p) => ({ id: p.id, name: p.name })),
      captain: event.namingUntil === null ? null : (players.find((p) => p.id === event.captains[id])?.name ?? null),
      won: winners.includes(id),
    })),
    results: event.results,
  };
}

/** What each team was marked right for on a song. */
export function teamSongMarks(event: PartyTeamEvent, token: string | null): Record<number, PartyMarks> {
  const marks: Record<number, PartyMarks> = {};
  for (const award of event.awards) {
    if (award.token === token && award.mark !== null) marks[award.teamId] = { ...marks[award.teamId], [award.mark]: award.points };
  }
  return marks;
}

/** How far through its songs the event is; null before the first. */
export function teamEventProgress(event: PartyTeamEvent, queue: PartyQueueItem[], index: number): { number: number; total: number } | null {
  const own = queue.flatMap((item, at) => (item.teamEvent === event.id ? [at] : []));
  const number = own.filter((at) => at <= index).length;
  return number ? { number, total: own.length } : null;
}
