import { spawn, type ChildProcess } from "node:child_process";
import type { PartyDomain } from "../utils/partyDomain.ts";
import { runTool, toolEnv } from "./localTools.ts";

// cloudflared's local status server takes the first free port of these.
const STATUS_PORTS = [20241, 20242, 20243, 20244, 20245];
const TIMEOUT_MS = 800;

interface TunnelConfig {
  config?: { ingress?: { service?: unknown }[] };
}

async function readStatus(port: number, path: string): Promise<unknown> {
  const response = await fetch(`http://127.0.0.1:${port}/${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`cloudflared answered ${response.status}`);
  return response.json();
}

function servesPort(config: unknown, port: number): boolean {
  const ingress = (config as TunnelConfig | null)?.config?.ingress;
  if (!Array.isArray(ingress)) return false;
  return ingress.some(({ service }) => {
    if (typeof service !== "string" || !URL.canParse(service)) return false;
    const url = new URL(service);
    return ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) && url.port === String(port);
  });
}

export interface QuickTunnel {
  url: string;
  /** Whether Cloudflare is connected, so the address opens. */
  ready: boolean;
  /** The port of its local status server, which tells its process apart. */
  statusPort: number;
}

async function tunnelAt(statusPort: number, targetPort: number, domain: PartyDomain | null): Promise<QuickTunnel | null> {
  try {
    const [tunnel, config, ready] = await Promise.all([
      readStatus(statusPort, "quicktunnel"),
      readStatus(statusPort, "config"),
      // Answers 503 until a connection is up.
      readStatus(statusPort, "ready").then(() => true, () => false),
    ]);
    const quick = (tunnel as { hostname?: unknown } | null)?.hostname;
    // Only a quick tunnel says its address. With a domain set up, any other one here is the domain's.
    const hostname = quick === "" && domain ? domain.hostname : quick;
    if (typeof hostname !== "string" || (hostname !== domain?.hostname && !/^[a-z0-9-]+\.trycloudflare\.com$/.test(hostname))) return null;
    return servesPort(config, targetPort) ? { url: `https://${hostname}`, ready, statusPort } : null;
  } catch {
    return null;
  }
}

/** The Cloudflare tunnel on this computer that leads to `targetPort`, or null. */
export async function findQuickTunnel(targetPort: number, domain: PartyDomain | null = null): Promise<QuickTunnel | null> {
  const found = await Promise.all(STATUS_PORTS.map((port) => tunnelAt(port, targetPort, domain)));
  return found.find((tunnel) => tunnel !== null) ?? null;
}

/** The host's own domain when one is set up, else a new trycloudflare.com address. */
export function tunnelArgs(targetPort: number, domain: PartyDomain | null): string[] {
  const url = ["--url", `http://127.0.0.1:${targetPort}`];
  return domain ? ["tunnel", "--no-autoupdate", "run", ...url, domain.tunnel] : ["tunnel", "--no-autoupdate", ...url];
}

export function launchQuickTunnel(targetPort: number, domain: PartyDomain | null = null): ChildProcess {
  return spawn("cloudflared", tunnelArgs(targetPort, domain), {
    env: toolEnv(),
    stdio: ["ignore", "ignore", "pipe"],
    windowsHide: true,
  });
}

/** The process id in `lsof -Fpc` output, only when that process is cloudflared. */
export function cloudflaredPid(output: string): number | null {
  const match = /^p(\d+)\nccloudflared$/m.exec(output);
  return match ? Number(match[1]) : null;
}

/** Stops a tunnel found on this computer, however it was started. */
export async function stopQuickTunnel(tunnel: QuickTunnel): Promise<boolean> {
  try {
    const listed = await runTool("lsof", ["-nP", "-a", `-iTCP:${tunnel.statusPort}`, "-sTCP:LISTEN", "-Fpc"], { timeoutMs: 5000, missing: "lsof is not available" });
    const pid = cloudflaredPid(listed.stdout.toString());
    if (!pid) return false;
    process.kill(pid, "SIGKILL");
    return true;
  } catch {
    return false;
  }
}
