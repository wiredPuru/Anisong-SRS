// Hand-kept copy of the server's TeamEventView (server/utils/partyTeamEvent.ts).
export type TeamEventPhase = "intro" | "playing" | "winner" | "scores";
export interface TeamEventTeam {
  id: number;
  name: string;
  color: number;
  score: number;
  members: { id: number; name: string }[];
  captain: string | null;
  won: boolean;
}
export interface TeamEventResult {
  id: number;
  name: string;
  teamId: number;
  before: number;
  earned: number;
  after: number;
}
export interface TeamEventView {
  phase: TeamEventPhase;
  label: string;
  songs: { wanted: number; found: number; ready: boolean };
  drawUntil: number;
  progress: { number: number; total: number } | null;
  teams: TeamEventTeam[];
  results: TeamEventResult[] | null;
}

export type TeamCategory = { kind: "genre" | "tag"; name: string } | { kind: "decade"; from: number };
export interface TeamEventSetup {
  /** Null is a surprise. */
  category: TeamCategory | null;
  songs: number;
  perTeam: number;
}
export const TEAM_EVENT_LIMITS = { songs: [1, 50], perTeam: [2, 10] } as const;

/** One per team, readable on the dark screens; ten teams is the most there can be. */
const TEAM_COLORS = ["#ff7a90", "#5ab0ff", "#ffd166", "#6fdc9b", "#c08bff", "#ff9f5a", "#4fd6d6", "#f79bd6", "#b5d94c", "#a9b4d0"] as const;
export const teamColor = (color: number): string => TEAM_COLORS[color % TEAM_COLORS.length]!;

export const CATEGORY_PICKS: readonly TeamCategory[] = [
  { kind: "tag", name: "Isekai" },
  ...["Romance", "Sports", "Mecha", "Music"].map((name) => ({ kind: "genre" as const, name })),
  { kind: "tag", name: "School" },
  ...["Horror", "Comedy"].map((name) => ({ kind: "genre" as const, name })),
  ...[1990, 2000, 2010, 2020].map((from) => ({ kind: "decade" as const, from })),
];

export const categoryLabel = (category: TeamCategory | null): string => (category === null ? "Surprise me" : category.kind === "decade" ? `${category.from}s` : category.name);
/** A category as the value of a form control. */
export const categoryKey = (category: TeamCategory | null): string => (category === null ? "surprise" : `${category.kind}:${category.kind === "decade" ? category.from : category.name}`);
export function categoryFromKey(key: string): TeamCategory | null {
  const at = key.indexOf(":");
  const [kind, value] = [key.slice(0, at), key.slice(at + 1)];
  if (kind === "decade" && Number.isInteger(Number(value))) return { kind, from: Number(value) };
  return (kind === "genre" || kind === "tag") && value ? { kind, name: value } : null;
}

export const SETUP_STORAGE_KEY = "gaqSrs:partyTeamEvent";
const DEFAULT_SETUP: TeamEventSetup = { category: null, songs: 10, perTeam: 2 };

export function clampSetupNumber(key: "songs" | "perTeam", value: number): number {
  const [min, max] = TEAM_EVENT_LIMITS[key];
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** The setup used last time; anything unreadable gives the usual one. */
export function parseStoredSetup(raw: string | null): TeamEventSetup {
  try {
    const { category, songs, perTeam } = JSON.parse(raw ?? "") as { category?: unknown; songs?: unknown; perTeam?: unknown };
    const number = (key: "songs" | "perTeam", value: unknown) => (typeof value === "number" && Number.isFinite(value) ? clampSetupNumber(key, value) : DEFAULT_SETUP[key]);
    return { category: typeof category === "string" ? categoryFromKey(category) : null, songs: number("songs", songs), perTeam: number("perTeam", perTeam) };
  } catch {
    return { ...DEFAULT_SETUP };
  }
}
export const serializeSetup = ({ category, songs, perTeam }: TeamEventSetup): string => JSON.stringify({ category: categoryKey(category), songs, perTeam });

/** "Isekai, 10 songs": what was found once that is known, and what was asked for until then. */
export function eventTitle({ label, songs }: Pick<TeamEventView, "label" | "songs">): string {
  const count = songs.ready && songs.found ? songs.found : songs.wanted;
  return `${label || "Surprise category"}, ${count} song${count === 1 ? "" : "s"}`;
}

export const progressLabel = ({ progress }: Pick<TeamEventView, "progress">): string => (progress ? `Song ${progress.number} of ${progress.total}` : "");

export const winnerHeading = (teams: readonly Pick<TeamEventTeam, "won">[]): string => {
  const winners = teams.filter(({ won }) => won).length;
  return winners === 0 ? "Nobody scored" : winners === 1 ? "The winning team" : "It's a tie";
};

/** The same teams with everyone in a random seat, for the draw on the TV. */
export function shuffledSeats(teams: readonly TeamEventTeam[], random: () => number = Math.random): TeamEventTeam[] {
  const everyone = teams.flatMap(({ members }) => members);
  for (let at = everyone.length - 1; at > 0; at -= 1) {
    const other = Math.floor(random() * (at + 1));
    [everyone[at], everyone[other]] = [everyone[other]!, everyone[at]!];
  }
  let next = 0;
  return teams.map((team) => ({ ...team, members: everyone.slice(next, (next += team.members.length)) }));
}

/** What comes after the winners and after the final scores, which both wait for the host; null at any other time. */
export function teamEventStep(event: Pick<TeamEventView, "phase"> | null): { label: string; text: string } | null {
  if (event?.phase === "winner") return { label: "Add points to everyone", text: "The winners are on the display. Next, everyone's own score goes up." };
  if (event?.phase === "scores") return { label: "Back to the game", text: "The new scores are on the display. The queue carries on from here." };
  return null;
}
