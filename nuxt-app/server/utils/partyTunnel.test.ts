import type { ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QuickTunnel } from "../lib/quickTunnel.ts";
import { createPartyTunnel, lastTunnelError, TUNNEL_CHECK_MS, TUNNEL_READY_CHECKS, TUNNEL_START_TIMEOUT_MS, TUNNEL_STARTING_CHECK_MS } from "./partyTunnel.ts";

const LINK: QuickTunnel = { url: "https://party-time.trycloudflare.com", ready: true, statusPort: 20241 };

function setup(stopOutside = vi.fn(async () => true)) {
  const world = { found: null as QuickTunnel | null, watching: true };
  const children: (EventEmitter & { stderr: EventEmitter; kill: ReturnType<typeof vi.fn> })[] = [];
  const onChange = vi.fn();
  const launch = vi.fn(() => {
    const child = Object.assign(new EventEmitter(), { stderr: new EventEmitter(), kill: vi.fn() });
    children.push(child);
    return child as unknown as ChildProcess;
  });
  const tunnel = createPartyTunnel({ find: async () => world.found, launch, stopOutside, watching: () => world.watching, onChange });
  return { world, children, onChange, launch, stopOutside, tunnel };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("createPartyTunnel", () => {
  it("starts, waits until Cloudflare is connected, then gives the link", async () => {
    const { world, tunnel, launch } = setup();
    await tunnel.start();
    expect(tunnel.status()).toEqual({ status: "starting", own: true, error: null });
    world.found = { ...LINK, ready: false };
    await vi.advanceTimersByTimeAsync(TUNNEL_STARTING_CHECK_MS);
    expect(tunnel.url()).toBeNull();
    world.found = LINK;
    await vi.advanceTimersByTimeAsync(TUNNEL_STARTING_CHECK_MS * (TUNNEL_READY_CHECKS - 1));
    expect(tunnel.url()).toBeNull();
    await vi.advanceTimersByTimeAsync(TUNNEL_STARTING_CHECK_MS);
    expect(tunnel.url()).toBe(LINK.url);
    expect(tunnel.status()).toEqual({ status: "on", own: true, error: null });
    await tunnel.start();
    expect(launch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(TUNNEL_START_TIMEOUT_MS);
    expect(tunnel.status().status).toBe("on");
  });

  it("asks for a temporary address only when told to", async () => {
    const { tunnel, launch } = setup();
    await tunnel.start();
    expect(launch).toHaveBeenLastCalledWith(false);
    await tunnel.stop();
    await tunnel.start(true);
    expect(launch).toHaveBeenLastCalledWith(true);
  });

  it("stops its own tunnel at once, even with a check under way", async () => {
    const { world, tunnel, children, stopOutside } = setup();
    await tunnel.start();
    world.found = LINK;
    await vi.advanceTimersByTimeAsync(TUNNEL_STARTING_CHECK_MS * TUNNEL_READY_CHECKS);
    expect(tunnel.status().status).toBe("on");
    vi.advanceTimersByTime(TUNNEL_CHECK_MS);
    await tunnel.stop();
    expect(children[0]!.kill).toHaveBeenCalledWith("SIGKILL");
    expect(stopOutside).not.toHaveBeenCalled();
    children[0]!.emit("exit");
    expect(tunnel.url()).toBeNull();
    expect(tunnel.status()).toEqual({ status: "off", own: false, error: null });
  });

  it("can be cancelled while starting", async () => {
    const { tunnel, children } = setup();
    await tunnel.start();
    await tunnel.stop();
    expect(children[0]!.kill).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(TUNNEL_START_TIMEOUT_MS);
    expect(tunnel.status()).toEqual({ status: "off", own: false, error: null });
  });

  it("launches nothing when stopped before it looked for a running tunnel", async () => {
    const { tunnel, launch } = setup();
    const starting = tunnel.start();
    await tunnel.stop();
    await starting;
    expect(launch).not.toHaveBeenCalled();
    expect(tunnel.status().status).toBe("off");
  });

  it("uses a tunnel that is already running, and can stop it", async () => {
    const { world, tunnel, launch, stopOutside } = setup();
    world.found = LINK;
    await tunnel.start();
    expect(launch).not.toHaveBeenCalled();
    expect(tunnel.status()).toEqual({ status: "on", own: false, error: null });
    await tunnel.stop();
    expect(stopOutside).toHaveBeenCalledWith(LINK);
    expect(tunnel.status().status).toBe("off");
  });

  it("keeps showing an outside tunnel it could not stop", async () => {
    const { world, tunnel } = setup(vi.fn(async () => false));
    world.found = LINK;
    await tunnel.start();
    await tunnel.stop();
    expect(tunnel.url()).toBe(LINK.url);
    expect(tunnel.status().error).toMatch(/could not be stopped/);
  });

  it("says when cloudflared is missing, quits, or never connects", async () => {
    const { tunnel, children } = setup();
    await tunnel.start();
    children[0]!.emit("error", Object.assign(new Error(), { code: "ENOENT" }));
    expect(tunnel.status()).toMatchObject({ status: "off", error: expect.stringMatching(/not installed/) });
    await tunnel.start();
    children[1]!.stderr.emit("data", Buffer.from("2026-12-26T10:00:00Z ERR failed to request quick Tunnel\n"));
    children[1]!.emit("exit");
    expect(tunnel.status()).toMatchObject({ status: "off", error: "Could not get a link: failed to request quick Tunnel" });
    await tunnel.start();
    await vi.advanceTimersByTimeAsync(TUNNEL_START_TIMEOUT_MS);
    expect(tunnel.status()).toMatchObject({ status: "off", error: expect.stringMatching(/did not answer/) });
    expect(children[2]!.kill).toHaveBeenCalled();
  });

  it("drops the link after two misses, and stops looking when nobody watches", async () => {
    const { world, tunnel } = setup();
    world.found = LINK;
    tunnel.watch();
    await vi.advanceTimersByTimeAsync(0);
    expect(tunnel.url()).toBe(LINK.url);
    world.found = null;
    await vi.advanceTimersByTimeAsync(TUNNEL_CHECK_MS);
    expect(tunnel.url()).toBe(LINK.url);
    await vi.advanceTimersByTimeAsync(TUNNEL_CHECK_MS);
    expect(tunnel.url()).toBeNull();
    world.watching = false;
    await vi.advanceTimersByTimeAsync(TUNNEL_CHECK_MS);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("lastTunnelError", () => {
  it("takes the last error line without its timestamp", () => {
    expect(lastTunnelError("a INF hello\nb ERR one\nc ERR two\nd INF bye")).toBe("two");
    expect(lastTunnelError("a INF hello")).toBeNull();
    expect(lastTunnelError("a INF hello\ntunnel credentials file not found\n")).toBe("tunnel credentials file not found");
  });
});
