import type { PartyHostCommand, PartyHostState } from "~/composables/usePartyHost";
import { hostHasGame, playingVideo } from "./partyHostActions";
import { answerReadiness, markToggles, type MarkToggle, type PartyMark } from "./partyMarks";
import { teamEventStep } from "./partyTeamEvent";

export interface HostMainStep {
  id: "event" | "resume" | "wrong" | "next" | "end" | "question" | "play" | "reveal";
  label: string;
  key: string;
  command: PartyHostCommand;
}

/** The button stays still for this long after it changes, so a double-click or a late press never does the new thing. */
export const MAIN_SETTLE_MS = 600;

/** What the host most likely does next, or null while a team event is being set up. */
export function hostMainStep(state: PartyHostState): HostMainStep | null {
  const event = teamEventStep(state.teamEvent);
  if (event) return { id: "event", label: event.label, key: "N", command: { type: "teamEvent", op: "continue" } };
  if (!hostHasGame(state) || (state.teamEvent && state.teamEvent.phase !== "playing")) return null;
  if (state.summaryVisible) return { id: "resume", label: "Keep playing", key: "", command: { type: "summary", visible: false } };
  if (state.buzz.playerId !== null && state.phase === "guessing") return { id: "wrong", label: "Wrong, play on", key: "Space", command: { type: "play" } };
  if (state.phase === "revealed") {
    const last = !state.teamEvent && state.index >= state.queue.length - 1;
    return { id: last ? "end" : "next", label: last ? "End game" : "Next song", key: "N", command: { type: "next" } };
  }
  if (!state.playing && !state.position?.currentTime) return { id: "play", label: "Play", key: "Space", command: { type: "play" } };
  if (playingVideo(state)) return { id: "question", label: "Next question", key: "R", command: { type: "newRound" } };
  return { id: "reveal", label: "Reveal", key: "R", command: { type: "reveal" } };
}

/** Who the bar offers points for: whoever is answering, then whoever was right, until the next song. */
export function buzzToScore(state: PartyHostState): { id: number; name: string; answering: boolean; next: string[] } | null {
  const id = state.buzz.playerId ?? state.buzz.winnerId;
  const nameOf = (player: number) => state.scoreboard.players.find((p) => p.id === player)?.name;
  const name = id === null ? undefined : nameOf(id);
  if (id === null || name === undefined) return null;
  const answering = state.buzz.playerId !== null;
  return { id, name, answering, next: answering ? state.buzz.waiting.flatMap((player) => nameOf(player) ?? []) : [] };
}

/** What that player got right so far; in a team event the whole team shares it. */
export function buzzMarks(state: PartyHostState, id: number): (MarkToggle & { mark: Exclude<PartyMark, "own"> })[] {
  const event = state.teamEvent;
  const team = event?.teams.find(({ members }) => members.some((member) => member.id === id));
  const marks = event ? { [id]: (team && event.marks[team.id]) ?? {} } : state.marks;
  return markToggles({ ...state, marks }, id).flatMap(({ mark, ...toggle }) => (mark === "own" ? [] : { mark, ...toggle }));
}

/** One line on where the song is, with what the scoreboard would otherwise have to be open for. */
export function hostBarStatus(state: PartyHostState): string {
  if (state.summaryVisible) return "Game over";
  const parts = [state.phase === "revealed" ? "Revealed" : state.playing ? "Guessing" : "Paused"];
  const ready = answerReadiness(state);
  if (ready && ready.total) parts.push(`${ready.ready} of ${ready.total} answers in`);
  if (state.skipVote) parts.push(`${state.skipVote.votes.length} of ${state.skipVote.needed} votes to skip`);
  return parts.join(" · ");
}
