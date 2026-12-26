import { spawn } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import type { PartyAnswer } from "../utils/partyGame.ts";
import {
  CENSOR_FRAME_WIDTH,
  CENSOR_FRAMES_PER_SECOND,
  CENSOR_SCAN_SECONDS,
  censorPrompt,
  jpegSize,
  mergeCensorFrames,
  parseCensorReply,
  parseClaudeOutput,
  type CensorUsage,
  type PartyCensorBox,
} from "../utils/partyCensorScan.ts";

const FFMPEG_TIMEOUT_MS = 60_000;
const CLAUDE_TIMEOUT_MS = 180_000;

/** A failure whose message is written for the host panel. */
export class CensorScanError extends Error {}

// An app opened from Finder gets a bare PATH without Homebrew or ~/.local/bin.
function toolEnv(): NodeJS.ProcessEnv {
  const extra = ["/opt/homebrew/bin", "/usr/local/bin", join(homedir(), ".local", "bin"), join(homedir(), ".claude", "local")];
  const env: NodeJS.ProcessEnv = { ...process.env, PATH: [process.env.PATH, ...extra].filter(Boolean).join(delimiter) };
  // With a key set, Claude Code bills the API instead of using the subscription.
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  return env;
}

interface RunResult {
  code: number | null;
  stdout: Buffer;
  stderr: string;
}

function run(command: string, args: string[], options: { cwd?: string; input?: string; timeoutMs: number; missing: string }): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: options.cwd, env: toolEnv(), stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill();
      reject(new CensorScanError(`${command} took too long`));
    }, options.timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));
    // A tool that quits early closes its input; its exit code tells the story.
    child.stdin.on("error", () => {});
    child.on("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(new CensorScanError(error.code === "ENOENT" ? options.missing : `${command} could not start`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout: Buffer.concat(stdout), stderr: Buffer.concat(stderr).toString() });
    });
    child.stdin.end(options.input ?? "");
  });
}

const FFMPEG_MISSING = "ffmpeg is not installed. In Terminal, run: brew install ffmpeg";

async function extractFrames(videoPath: string, folder: string): Promise<Buffer[]> {
  const filter = `fps=${CENSOR_FRAMES_PER_SECOND},scale=${CENSOR_FRAME_WIDTH}:-2`;
  const args = ["-nostdin", "-v", "error", "-t", String(CENSOR_SCAN_SECONDS), "-i", videoPath, "-an", "-vf", filter, "-q:v", "4", join(folder, "frame-%03d.jpg")];
  const result = await run("ffmpeg", args, { timeoutMs: FFMPEG_TIMEOUT_MS, missing: FFMPEG_MISSING });
  const names = (await readdir(folder)).filter((name) => name.endsWith(".jpg")).sort();
  if (result.code !== 0 || !names.length) throw new CensorScanError("ffmpeg could not read this video");
  return Promise.all(names.map((name) => readFile(join(folder, name))));
}

/** The one user message sent to Claude: every numbered frame, then the question. */
function buildMessage(frames: Buffer[], prompt: string): string {
  const content = frames.flatMap((frame, i) => [
    { type: "text", text: `Frame ${i + 1}` },
    { type: "image", source: { type: "base64", media_type: "image/jpeg", data: frame.toString("base64") } },
  ]);
  return `${JSON.stringify({ type: "user", message: { role: "user", content: [...content, { type: "text", text: prompt }] } })}\n`;
}

async function askClaude(input: string, model: string, cwd: string) {
  // No tools, MCP servers or settings files: it only looks at the frames it is sent.
  const args = [
    "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
    "--model", model, "--tools", "", "--strict-mcp-config", "--setting-sources", "",
    "--system-prompt", "You find text in video frames and answer with JSON only.",
  ];
  const result = await run("claude", args, {
    cwd,
    input,
    timeoutMs: CLAUDE_TIMEOUT_MS,
    missing: "Claude Code is not installed on this computer, so nothing can be scanned.",
  });
  const reply = parseClaudeOutput(result.stdout.toString());
  if (!reply) throw new CensorScanError(result.stderr.trim().split("\n").pop()?.slice(0, 200) || "Claude gave no answer");
  if ("error" in reply) throw new CensorScanError(reply.error.slice(0, 200));
  return reply;
}

/** Finds the answer-revealing text at the start of a clip with the local Claude Code. */
export async function scanClipForTitles(videoPath: string, answer: PartyAnswer, model: string): Promise<{ boxes: PartyCensorBox[]; usage: CensorUsage }> {
  const folder = await mkdtemp(join(tmpdir(), "gaq-censor-"));
  try {
    const frames = await extractFrames(videoPath, folder);
    const size = jpegSize(frames[0]!);
    if (!size) throw new CensorScanError("ffmpeg could not read this video");
    const reply = await askClaude(buildMessage(frames, censorPrompt(answer, frames.length, size)), model, folder);
    const found = parseCensorReply(reply.text, frames.length, size);
    if (!found) throw new CensorScanError("Claude's answer could not be read");
    return { boxes: mergeCensorFrames(found), usage: reply.usage };
  } finally {
    await rm(folder, { recursive: true, force: true }).catch(() => {});
  }
}

/** One still from a clip, for the host to check a blur box against. */
export async function clipStill(videoPath: string, seconds: number): Promise<Buffer> {
  const args = ["-nostdin", "-v", "error", "-ss", seconds.toFixed(2), "-i", videoPath, "-frames:v", "1", "-vf", "scale=480:-2", "-f", "mjpeg", "pipe:1"];
  const result = await run("ffmpeg", args, { timeoutMs: FFMPEG_TIMEOUT_MS, missing: FFMPEG_MISSING });
  if (result.code !== 0 || !result.stdout.length) throw new CensorScanError("ffmpeg could not read this video");
  return result.stdout;
}
