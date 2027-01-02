import { clockLabel } from "./partyVideoCopy";

/** Copy of TimedVideoAnswer in server/utils/partyVideoAnswers.ts. */
export interface VideoKeyAnswer {
  anime: string | null;
  type: "OP" | "ED" | "IN" | null;
  number: number | null;
  song: string | null;
  artist: string | null;
  start: number;
  end: number;
}

/** The part of a video reading its progress line needs. */
export interface VideoReadProgress {
  step: "waiting" | "reading" | "matching";
  percent: number;
}

export function readLabel({ step, percent }: VideoReadProgress): string {
  if (step === "waiting") return "Waiting for another video to be read";
  return `${step === "reading" ? "Reading the answers" : "Finding the songs"} · ${percent}%`;
}

/** The answer to what is playing: the one on screen or the next to come. -1 once all have been shown. */
export function currentAnswer(answers: readonly VideoKeyAnswer[], seconds: number): number {
  return answers.findIndex((answer) => seconds < answer.end);
}

/** Where the question an answer belongs to starts: once the answer before it is off the screen. */
export const questionStart = (answers: readonly VideoKeyAnswer[], index: number): number => answers[index - 1]?.end ?? 0;

export const answerTitle = ({ anime, song }: VideoKeyAnswer): string => anime ?? song ?? "";

/** The line under the title: which theme, the song and the artist, as far as the video shows them. */
export function answerDetails({ anime, type, number, song, artist }: VideoKeyAnswer): string {
  const slot = type === "IN" ? "Insert" : type && `${type}${number ?? ""}`;
  return [slot, anime ? song : null, artist].filter(Boolean).join(" · ");
}

export function revealLabel(answer: VideoKeyAnswer, seconds: number): string {
  return seconds >= answer.start ? "On screen now" : `Shown in ${clockLabel(Math.ceil(answer.start - seconds))}`;
}
