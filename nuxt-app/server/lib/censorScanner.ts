import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PartyAnswer } from "../utils/partyGame.ts";
import {
  addUsage,
  CENSOR_FRAME_WIDTH,
  CENSOR_FRAMES_PER_SECOND,
  CENSOR_SCAN_SECONDS,
  censorPrompt,
  frameChunks,
  jpegSize,
  mergeCensorFrames,
  parseCensorReply,
  type CensorFrameBox,
  type CensorUsage,
  type FrameRange,
  type ImageSize,
  type PartyCensorBox,
} from "../utils/partyCensorScan.ts";
import { askClaudeCode, LocalToolError, runTool } from "./localTools.ts";
import { missingTool } from "../utils/installHint.ts";

const FFMPEG_TIMEOUT_MS = 120_000;
const CLAUDE_TIMEOUT_MS = 240_000;
const CHUNKS_AT_ONCE = 2;

const FFMPEG_MISSING = missingTool("ffmpeg");

async function extractFrames(videoPath: string, folder: string): Promise<Buffer[]> {
  const filter = `fps=${CENSOR_FRAMES_PER_SECOND},scale=${CENSOR_FRAME_WIDTH}:-2`;
  const args = ["-nostdin", "-v", "error", "-t", String(CENSOR_SCAN_SECONDS), "-i", videoPath, "-an", "-vf", filter, "-q:v", "4", join(folder, "frame-%03d.jpg")];
  const result = await runTool("ffmpeg", args, { timeoutMs: FFMPEG_TIMEOUT_MS, missing: FFMPEG_MISSING });
  const names = (await readdir(folder)).filter((name) => name.endsWith(".jpg")).sort();
  if (result.code !== 0 || !names.length) throw new LocalToolError("ffmpeg could not read this video");
  return Promise.all(names.map((name) => readFile(join(folder, name))));
}

/** Every numbered frame, then the question. */
function buildContent(frames: Buffer[], first: number, prompt: string): object[] {
  const content = frames.flatMap((frame, i) => [
    { type: "text", text: `Frame ${first + i}` },
    { type: "image", source: { type: "base64", media_type: "image/jpeg", data: frame.toString("base64") } },
  ]);
  return [...content, { type: "text", text: prompt }];
}

async function scanFrames(frames: Buffer[], range: FrameRange, size: ImageSize, answer: PartyAnswer, model: string, cwd: string): Promise<{ found: CensorFrameBox[]; usage: CensorUsage }> {
  const content = buildContent(frames.slice(range.first - 1, range.last), range.first, censorPrompt(answer, range, size));
  const reply = await askClaudeCode(content, {
    model,
    system: "You find text in video frames and answer with JSON only.",
    cwd,
    timeoutMs: CLAUDE_TIMEOUT_MS,
  });
  const found = parseCensorReply(reply.text, range, size);
  if (!found) throw new LocalToolError("Claude's answer could not be read");
  return { found, usage: reply.usage };
}

/** Finds the answer-revealing text anywhere in a clip with the local Claude Code. */
export async function scanClipForTitles(videoPath: string, answer: PartyAnswer, model: string): Promise<{ boxes: PartyCensorBox[]; usage: CensorUsage }> {
  const folder = await mkdtemp(join(tmpdir(), "gaq-censor-"));
  try {
    const frames = await extractFrames(videoPath, folder);
    const size = jpegSize(frames[0]!);
    if (!size) throw new LocalToolError("ffmpeg could not read this video");
    const chunks = frameChunks(frames.length);
    const found: CensorFrameBox[] = [];
    let usage: CensorUsage = { inputTokens: 0, outputTokens: 0, costUsd: 0 };
    for (let at = 0; at < chunks.length; at += CHUNKS_AT_ONCE) {
      const parts = await Promise.all(chunks.slice(at, at + CHUNKS_AT_ONCE).map((range) => scanFrames(frames, range, size, answer, model, folder)));
      for (const part of parts) {
        found.push(...part.found);
        usage = addUsage(usage, part.usage);
      }
    }
    return { boxes: mergeCensorFrames(found), usage };
  } finally {
    await rm(folder, { recursive: true, force: true }).catch(() => {});
  }
}

/** One still from a clip, for the host to check a blur box against. */
export async function clipStill(videoPath: string, seconds: number): Promise<Buffer> {
  const args = ["-nostdin", "-v", "error", "-ss", seconds.toFixed(2), "-i", videoPath, "-frames:v", "1", "-vf", "scale=480:-2", "-f", "mjpeg", "pipe:1"];
  const result = await runTool("ffmpeg", args, { timeoutMs: FFMPEG_TIMEOUT_MS, missing: FFMPEG_MISSING });
  if (result.code !== 0 || !result.stdout.length) throw new LocalToolError("ffmpeg could not read this video");
  return result.stdout;
}
