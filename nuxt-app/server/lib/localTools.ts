import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { parseClaudeOutput, type CensorUsage } from "../utils/partyCensorScan.ts";

/** A failure whose message is written for the host panel. */
export class LocalToolError extends Error {}

// An app opened from Finder gets a bare PATH without Homebrew or ~/.local/bin.
export function toolEnv(): NodeJS.ProcessEnv {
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

export function runTool(command: string, args: string[], options: { cwd?: string; input?: string; timeoutMs: number; missing: string; onOutput?: (text: string) => void }): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: options.cwd, env: toolEnv(), stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill();
      reject(new LocalToolError(`${command} took too long`));
    }, options.timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout.push(chunk);
      options.onOutput?.(chunk.toString());
    });
    child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));
    // A tool that quits early closes its input; its exit code tells the story.
    child.stdin.on("error", () => {});
    child.on("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(new LocalToolError(error.code === "ENOENT" ? options.missing : `${command} could not start`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout: Buffer.concat(stdout), stderr: Buffer.concat(stderr).toString() });
    });
    child.stdin.end(options.input ?? "");
  });
}

/** One question to the signed-in Claude Code: `content` is the user message's content blocks. */
export async function askClaudeCode(
  content: object[],
  options: { model: string; system: string; cwd: string; timeoutMs: number; effort?: "low" },
): Promise<{ text: string; usage: CensorUsage }> {
  // No tools, MCP servers or settings files: it only sees what it is sent.
  const args = [
    "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
    "--model", options.model, "--tools", "", "--strict-mcp-config", "--setting-sources", "",
    "--system-prompt", options.system,
    ...(options.effort ? ["--effort", options.effort] : []),
  ];
  const result = await runTool("claude", args, {
    cwd: options.cwd,
    input: `${JSON.stringify({ type: "user", message: { role: "user", content } })}\n`,
    timeoutMs: options.timeoutMs,
    missing: "Claude Code is not installed on this computer.",
  });
  const reply = parseClaudeOutput(result.stdout.toString());
  if (!reply) throw new LocalToolError(result.stderr.trim().split("\n").pop()?.slice(0, 200) || "Claude gave no answer");
  if ("error" in reply) throw new LocalToolError(reply.error.slice(0, 200));
  return reply;
}
