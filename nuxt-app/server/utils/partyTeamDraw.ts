import type { PartyPlayer } from "./partyGame.ts";

export type TeamDraw = { name: string; members: number[] }[];

/**
 * How many go in each team. One player left over joins a team, more make a team
 * of their own, and there are always two teams, so only two or three players can
 * leave someone alone.
 */
export function teamSizes(players: number, perTeam: number): number[] {
  const full = Math.floor(players / perTeam);
  const left = players % perTeam;
  const sizes = Array.from({ length: full }, () => perTeam);
  if (left === 1 && full) sizes[0]! += 1;
  else if (left) sizes.push(left);
  return sizes.length > 1 ? sizes : [Math.ceil(players / 2), Math.floor(players / 2)];
}

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
const pairsOf = (team: readonly number[]) => team.flatMap((a, at) => team.slice(at + 1).map((b) => pairKey(a, b)));

const DRAWS = 400;
/** How much an uneven draw still has a chance: 0 would always take the most even one. */
const LUCK = 0.25;

/** Random teams, leaning to even ones by current points, with as few of `last`'s pairings as the numbers allow. */
export function drawTeams(
  players: Pick<PartyPlayer, "id" | "score">[],
  perTeam: number,
  { last = [], not = [], random = Math.random }: { last?: number[][]; not?: number[][]; random?: () => number } = {},
): number[][] {
  const sizes = teamSizes(players.length, perTeam);
  const scoreOf = new Map(players.map(({ id, score }) => [id, score]));
  const all = players.map(({ score }) => score);
  const range = Math.max(...all) - Math.min(...all) || 1;
  const met = new Set(last.flatMap(pairsOf));
  const keyOf = (teams: number[][]) => teams.map((team) => [...team].sort((a, b) => a - b).join(",")).sort().join("|");

  const draws = new Map<string, { teams: number[][]; repeats: number; uneven: number }>();
  for (let n = 0; n < DRAWS; n += 1) {
    const order = shuffled(players.map(({ id }) => id), random);
    const teams = sizes.map((size) => order.splice(0, size));
    const key = keyOf(teams);
    if (draws.has(key)) continue;
    // By average, so a bigger team is not taken for a stronger one.
    const averages = teams.map((team) => team.reduce((sum, id) => sum + scoreOf.get(id)!, 0) / team.length);
    draws.set(key, { teams, repeats: teams.flatMap(pairsOf).filter((pair) => met.has(pair)).length, uneven: (Math.max(...averages) - Math.min(...averages)) / range });
  }
  // A reshuffle that changes nothing would look broken, unless there is no other way to split.
  if (draws.size > 1) draws.delete(keyOf(not));
  const least = Math.min(...[...draws.values()].map(({ repeats }) => repeats));
  const open = [...draws.values()].filter(({ repeats }) => repeats === least);
  const weights = open.map(({ uneven }) => Math.exp(-uneven / LUCK));
  let at = random() * weights.reduce((sum, weight) => sum + weight, 0);
  const picked = open.find((_, n) => (at -= weights[n]!) < 0) ?? open[0]!;
  return shuffled(picked.teams, random);
}

const FIRST = ["Sleepy", "Turbo", "Secret", "Golden", "Midnight", "Dancing", "Hungry", "Cosmic", "Fearless", "Sneaky", "Lucky", "Screaming", "Magical", "Tiny", "Legendary", "Runaway"];
const SECOND = ["Tanuki", "Onigiri", "Kitsune", "Ramen", "Mecha", "Senpai", "Slimes", "Ninjas", "Shiba", "Dango", "Oni", "Catgirls", "Isekai Trucks", "Pocky", "Kaiju", "Extras"];

/** A different made-up name for each team, none sharing a word. */
export function funTeamNames(count: number, random: () => number = Math.random): string[] {
  const second = shuffled(SECOND, random);
  return shuffled(FIRST, random).slice(0, count).map((word, n) => `${word} ${second[n]}`);
}
