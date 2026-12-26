import type { PartyHostState } from "~/composables/usePartyHost";

export type ChoiceCategory = "title" | "song" | "artist" | "studio" | "year" | "score" | "season" | "format";

export const CHOICE_CATEGORIES: readonly { id: ChoiceCategory; label: string }[] = [
  { id: "title", label: "Anime title" },
  { id: "song", label: "Song name" },
  { id: "artist", label: "Artist" },
  { id: "studio", label: "Studio" },
  { id: "year", label: "Year (ranges)" },
  { id: "score", label: "AniList score (ranges)" },
  { id: "season", label: "Season" },
  { id: "format", label: "Format (TV, movie...)" },
];

export function choicesOpen(host: Pick<PartyHostState, "choices" | "choicesLoading">): boolean {
  return host.choices !== null || host.choicesLoading;
}

/** Why the current song cannot be asked about this way, or null when it can. */
export function choiceUnavailable(host: Pick<PartyHostState, "queue" | "index" | "phase">, category: ChoiceCategory): string | null {
  const answer = host.queue[host.index]?.answer;
  if (!answer) return "Start a game first";
  if (host.phase !== "guessing") return "The answer is already out";
  const { facts } = answer;
  const known = {
    title: Boolean(answer.animeTitleEnglish),
    song: Boolean(answer.songTitle),
    artist: Boolean(answer.artistName) && answer.artistName !== "Unknown Artist",
    studio: (facts?.studios.length ?? 0) > 0,
    year: facts?.year != null,
    score: facts?.averageScore != null,
    season: facts?.season != null,
    format: facts?.format != null,
  }[category];
  return known ? null : "Not known for this song";
}

/** One line on how the open question is going; null when none is open. */
export function choiceStatus(host: Pick<PartyHostState, "choices" | "choicesLoading" | "choicePicks" | "scoreboard">): string | null {
  if (host.choicesLoading) return "Claude is writing the options...";
  if (!host.choices) return null;
  const phones = host.scoreboard.players.filter((player) => player.phone).length;
  const answered = `${Object.keys(host.choicePicks).length} of ${phones} answered`;
  return host.choices.source === "library" ? `${answered}. Claude could not be used, so the options are from your library.` : answered;
}
