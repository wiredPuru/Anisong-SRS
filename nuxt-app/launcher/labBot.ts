type TypedField = "anime" | "slot" | "song" | "artist";
export type TypedAnswer = Record<TypedField, string>;

/** The parts of a phone's own view (PartyPlayerState) a bot plays from. */
export interface BotView {
  phase: "idle" | "guessing" | "revealed";
  song: { number: number } | null;
  skipVote: { voted: boolean } | null;
  choices: { options: string[]; guess: { min: number; max: number } | null; picked: number | null } | null;
  typing: { fields: { id: TypedField }[]; ready: boolean } | null;
  buzzer: { canBuzz: boolean };
}

/** The right answer, which only the lab may read, from the host's view. */
export interface BotTruth {
  anime: string;
  slot: string;
  song: string;
  artist: string;
  choice: number | null;
}

export interface BotSettings {
  /** How often a bot is right, 0-100. */
  accuracy: number;
  /** About how long a bot thinks, in seconds. */
  delay: number;
  skips: boolean;
}

export type BotTask = "buzz" | "choice" | "answer" | "skip";
export interface BotMemory {
  key: string;
  at: number;
}

const BUZZ_AGAIN_MS = 10_000;

export function botTask(view: BotView, skips: boolean): BotTask | null {
  if (!view.song) return null;
  if (view.phase === "revealed") return skips && view.skipVote && !view.skipVote.voted ? "skip" : null;
  if (view.phase !== "guessing") return null;
  if (view.choices) return view.choices.picked === null ? "choice" : null;
  if (view.typing) return view.typing.ready ? null : "answer";
  return view.buzzer.canBuzz ? "buzz" : null;
}

/** Waits a human-looking while for each new thing to do, then does it once. */
export function botTurn(view: BotView, memory: BotMemory | null, settings: BotSettings, now: number, random = Math.random): { memory: BotMemory | null; act: BotTask | null } {
  const task = botTask(view, settings.skips);
  if (!task) return { memory, act: null };
  const key = `${view.song!.number}:${task}`;
  if (memory?.key !== key) return { memory: { key, at: now + settings.delay * 1000 * (0.4 + random() * 1.2) }, act: null };
  if (now < memory.at) return { memory, act: null };
  return { memory: { key, at: task === "buzz" ? now + BUZZ_AGAIN_MS : Infinity }, act: task };
}

export function botPick({ options, guess }: NonNullable<BotView["choices"]>, correct: number, right: boolean, random = Math.random): number {
  if (right) return correct;
  if (guess) {
    const off = 1 + Math.floor(random() * 8);
    return correct + off <= guess.max ? correct + off : Math.max(guess.min, correct - off);
  }
  const wrong = options.map((_, index) => index).filter((index) => index !== correct);
  return wrong[Math.floor(random() * wrong.length)] ?? correct;
}

const WRONG: TypedAnswer = { anime: "Not This Show", slot: "OP99", song: "Not This Song", artist: "Nobody" };

export function botAnswer(fields: readonly { id: TypedField }[], truth: BotTruth, isRight: () => boolean): TypedAnswer {
  const answer: TypedAnswer = { anime: "", slot: "", song: "", artist: "" };
  for (const { id } of fields) {
    const right = id === "slot" ? (/^(?:OP|ED)\d+/.exec(truth.slot)?.[0] ?? "IN") : truth[id];
    answer[id] = isRight() ? right : WRONG[id];
  }
  return answer;
}
