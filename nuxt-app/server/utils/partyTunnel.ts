import type { ChildProcess } from "node:child_process";
import type { QuickTunnel } from "../lib/quickTunnel.ts";
import { missingTool } from "./installHint.ts";

export const TUNNEL_CHECK_MS = 5000;
export const TUNNEL_STARTING_CHECK_MS = 1000;
export const TUNNEL_START_TIMEOUT_MS = 45_000;
// A new address takes a moment to reach DNS after Cloudflare connects, and a
// phone that opens it too early remembers "not found" for minutes.
export const TUNNEL_READY_CHECKS = 6;
// One slow answer should not swap the address on screen.
const TUNNEL_MISSES = 2;

export interface PartyTunnelStatus {
  status: "off" | "starting" | "on";
  /** Started from the host panel, so it stops with the party server. */
  own: boolean;
  /** Why it is not running, when that was not the host's doing. */
  error: string | null;
}

interface PartyTunnelOptions {
  find(): Promise<QuickTunnel | null>;
  /** `temporary` asks for a new address even when the host has a domain. */
  launch(temporary: boolean): ChildProcess;
  /** Stops a tunnel this server did not start; false when it could not. */
  stopOutside(tunnel: QuickTunnel): Promise<boolean>;
  /** Whether anyone is looking, so there is a reason to keep checking. */
  watching(): boolean;
  onChange(): void;
}

/** The last problem cloudflared reported, without its timestamp. */
export function lastTunnelError(log: string): string | null {
  const lines = log.split("\n").filter((entry) => entry.trim());
  // A setup problem is printed bare, without a level.
  const line = lines.filter((entry) => / ERR /.test(entry)).pop() ?? lines.filter((entry) => !/ (INF|WRN|DBG) /.test(entry)).pop();
  return line ? line.replace(/^.* ERR /, "").trim().slice(0, 200) : null;
}

/** The Cloudflare tunnel that lets players join from anywhere: started and stopped here, or found already running. */
export function createPartyTunnel(options: PartyTunnelOptions) {
  let found: QuickTunnel | null = null;
  let child: ChildProcess | null = null;
  let starting = false;
  let error: string | null = null;
  let misses = 0;
  let readyChecks = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let deadline: ReturnType<typeof setTimeout> | null = null;
  // Bumped by start and stop, so a check already under way cannot undo them.
  let turn = 0;

  function endStarting(): void {
    starting = false;
    if (deadline) clearTimeout(deadline);
    deadline = null;
  }

  function killChild(): void {
    const ending = child;
    child = null;
    // Asked politely, cloudflared keeps serving open phones for up to 30 seconds.
    ending?.kill("SIGKILL");
  }

  function fail(message: string): void {
    turn += 1;
    endStarting();
    killChild();
    found = null;
    error = message;
    options.onChange();
  }

  async function check(): Promise<void> {
    const mine = turn;
    const result = await options.find();
    if (mine === turn) settle(result);
    schedule();
  }

  function settle(result: QuickTunnel | null): void {
    if (starting) {
      readyChecks = result?.ready ? readyChecks + 1 : 0;
      if (readyChecks < TUNNEL_READY_CHECKS) return;
    }
    misses = result ? 0 : misses + 1;
    if (result?.url === found?.url || (!result && misses < TUNNEL_MISSES)) return;
    found = result;
    if (result) {
      endStarting();
      error = null;
    }
    options.onChange();
  }

  function schedule(): void {
    if (timer) clearTimeout(timer);
    timer = starting || options.watching() ? setTimeout(() => void check(), starting ? TUNNEL_STARTING_CHECK_MS : TUNNEL_CHECK_MS) : null;
  }

  function follow(process: ChildProcess): void {
    let log = "";
    process.stderr?.on("data", (chunk: Buffer) => (log = (log + chunk.toString()).slice(-4000)));
    process.on("error", (cause: NodeJS.ErrnoException) => {
      if (child !== process) return;
      fail(cause.code === "ENOENT" ? missingTool("cloudflared") : "cloudflared could not start.");
    });
    process.on("exit", (code, signal) => {
      if (child !== process) return;
      const reason = lastTunnelError(log) ?? (signal ? `cloudflared was stopped (${signal})` : code ? `cloudflared exited with code ${code}` : null);
      fail(`${starting ? "Could not get a link" : "The online link stopped on its own"}${reason ? `: ${reason}` : "."}`);
    });
  }

  return {
    url: (): string | null => found?.url ?? null,
    status: (): PartyTunnelStatus => ({ status: found ? "on" : starting ? "starting" : "off", own: child !== null, error }),
    watch(): void {
      if (!timer) timer = setTimeout(() => void check(), 0);
    },
    /** Does nothing when a link is already up or on its way. */
    async start(temporary = false): Promise<void> {
      if (starting || found) return;
      starting = true;
      readyChecks = 0;
      error = null;
      turn += 1;
      const mine = turn;
      options.onChange();
      const running = await options.find();
      if (mine !== turn) return;
      if (running) {
        endStarting();
        settle(running);
        return schedule();
      }
      // One of ours that stopped answering would otherwise be left behind.
      killChild();
      child = options.launch(temporary);
      follow(child);
      deadline = setTimeout(() => fail("Cloudflare did not answer. Check the internet connection and try again."), TUNNEL_START_TIMEOUT_MS);
      schedule();
    },
    async stop(): Promise<void> {
      const outside = child ? null : found;
      turn += 1;
      endStarting();
      killChild();
      found = null;
      misses = 0;
      error = null;
      if (outside && !(await options.stopOutside(outside))) {
        found = outside;
        error = "This link was started outside the host panel and could not be stopped from here.";
      }
      options.onChange();
    },
    /** For the way out, when nothing can be waited for. */
    kill: killChild,
  };
}
