import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ANSWER_PROMPT, joinAnswers, parseAnswerReply, timeAnswers, type TimedVideoAnswer } from "../utils/partyVideoAnswers.ts";
import { askClaudeCode, LocalToolError, runTool } from "./localTools.ts";
import { missingTool } from "../utils/installHint.ts";

const PIECE_SECONDS = 120;
const SECONDS_PER_FRAME = 2;
const FRAME_WIDTH = 480;
const PIECES_AT_ONCE = 2;
const FFMPEG_TIMEOUT_MS = 120_000;
const CLAUDE_TIMEOUT_MS = 120_000;

async function readPiece(videoPath: string, start: number): Promise<TimedVideoAnswer[]> {
  const folder = await mkdtemp(join(tmpdir(), "gaq-answers-"));
  try {
    // Two threads, so a game playing on this computer meanwhile stays smooth.
    const args = ["-nostdin", "-v", "error", "-threads", "2", "-ss", String(start), "-t", String(PIECE_SECONDS), "-i", videoPath, "-an", "-vf", `fps=1/${SECONDS_PER_FRAME},scale=${FRAME_WIDTH}:-2`, "-q:v", "4", join(folder, "%03d.jpg")];
    const result = await runTool("ffmpeg", args, { timeoutMs: FFMPEG_TIMEOUT_MS, missing: missingTool("ffmpeg") });
    if (result.code !== 0) throw new LocalToolError("ffmpeg could not read this video.");
    const names = (await readdir(folder)).sort();
    // The last piece can be shorter than one frame.
    if (!names.length) return [];
    const frames = await Promise.all(names.map((name) => readFile(join(folder, name), "base64")));
    const content = frames.flatMap((data, i) => [
      { type: "text", text: `Frame ${i + 1}` },
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data } },
    ]);
    const reply = await askClaudeCode([...content, { type: "text", text: ANSWER_PROMPT }], {
      model: "sonnet",
      effort: "low",
      system: "You read text in video frames and answer with JSON only.",
      cwd: folder,
      timeoutMs: CLAUDE_TIMEOUT_MS,
    });
    const answers = parseAnswerReply(reply.text);
    if (!answers) throw new LocalToolError("Claude's answer could not be read.");
    return timeAnswers(answers, names.length, start, SECONDS_PER_FRAME);
  } finally {
    await rm(folder, { recursive: true, force: true }).catch(() => {});
  }
}

/** Every answer a video shows, in order, read by the host's signed-in Claude Code. */
export async function readVideoAnswers(videoPath: string, duration: number, onProgress: (done: number) => void, signal: AbortSignal): Promise<TimedVideoAnswer[]> {
  const starts = Array.from({ length: Math.max(1, Math.ceil(duration / PIECE_SECONDS)) }, (_, i) => i * PIECE_SECONDS);
  const pieces: TimedVideoAnswer[][] = [];
  let next = 0;
  let done = 0;
  let failed = false;
  const work = async () => {
    while (next < starts.length && !failed) {
      signal.throwIfAborted();
      const at = next++;
      try {
        pieces[at] = await readPiece(videoPath, starts[at]!).catch(() => readPiece(videoPath, starts[at]!));
      } catch (error) {
        failed = true;
        throw error;
      }
      onProgress(++done / starts.length);
    }
  };
  await Promise.all(Array.from({ length: PIECES_AT_ONCE }, work));
  signal.throwIfAborted();
  return joinAnswers(pieces);
}
